import { CameraView, useCameraPermissions } from 'expo-camera';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { useKeepAwake } from 'expo-keep-awake';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Card, colors, Muted, Title } from '../../components/ui';
import { MEDIA_BUCKET, supabase } from '../../lib/supabase';

/** How often a new frame goes to the customer. */
const EVERY_MS = 2000;

/**
 * Bench camera mode. The phone sits on a stand over the repair mat and sends a
 * fresh picture to the customer's app every 2 seconds while the job is on the bench.
 */
export default function BenchCamera() {
  useKeepAwake();
  const { id } = useLocalSearchParams<{ id: string }>();
  const jobId = Number(id);
  const [perm, requestPerm] = useCameraPermissions();
  const cam = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [live, setLive] = useState(true);
  const [sent, setSent] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const busy = useRef(false);

  useEffect(() => {
    supabase.from('repair_bookings').select('booking_no, model_text').eq('id', jobId).single().then(({ data }) => {
      if (data) setTitle(`${data.booking_no} · ${data.model_text}`);
    });
  }, [jobId]);

  // Stop by itself when the job leaves the bench.
  const checkBench = useCallback(async () => {
    const { data, error } = await supabase.from('repair_bookings').select('status').eq('id', jobId).maybeSingle();
    // The camera can only see jobs on the bench, so "no row" also means the repair is over.
    if ((data && !['on_bench', 'awaiting_approval'].includes(data.status)) || (!data && !error)) {
      setLive(false);
      setProblem('This repair is finished. Camera stopped.');
      return false;
    }
    return true;
  }, [jobId]);
  useEffect(() => {
    const t = setInterval(checkBench, 15_000);
    return () => clearInterval(t);
  }, [checkBench]);

  useEffect(() => {
    if (!ready || !live) return;
    const t = setInterval(async () => {
      if (busy.current || !cam.current) return;
      busy.current = true;
      try {
        const shot = await cam.current.takePictureAsync({ quality: 0.4, shutterSound: false, skipProcessing: true });
        const small = await manipulateAsync(shot.uri, [{ resize: { width: 720 } }], { compress: 0.55, format: SaveFormat.JPEG });
        const body = await (await fetch(small.uri)).arrayBuffer();
        const { error } = await supabase.storage.from(MEDIA_BUCKET).upload(`${jobId}/live.jpg`, body, { contentType: 'image/jpeg', upsert: true });
        if (error) throw error;
        await supabase.rpc('repair_live_ping', { p_booking: jobId });
        setSent((n) => n + 1);
        setProblem(null);
      } catch (e) {
        // A refused upload usually means the repair just finished; check before retrying.
        if (await checkBench()) {
          setProblem(e && typeof e === 'object' && 'message' in e ? String((e as { message: unknown }).message) : 'Upload failed, retrying…');
        }
      }
      busy.current = false;
    }, EVERY_MS);
    return () => clearInterval(t);
  }, [ready, live, jobId, checkBench]);

  if (!perm) return <View style={{ flex: 1, backgroundColor: '#000' }} />;
  if (!perm.granted) {
    return (
      <SafeAreaView style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: colors.bg }}>
        <Card>
          <Title>Camera permission needed</Title>
          <Muted>The bench camera shows the repair live to the customer.</Muted>
          <Button label="Allow camera" onPress={requestPerm} />
        </Card>
      </SafeAreaView>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <CameraView ref={cam} style={{ flex: 1 }} facing="back" onCameraReady={() => setReady(true)} />
      <SafeAreaView style={{ position: 'absolute', top: 0, left: 0, right: 0, padding: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: live ? '#DC2626' : '#374151', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
            <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: '#fff' }} />
            <Text style={{ color: '#fff', fontWeight: '900' }}>{live ? 'LIVE' : 'PAUSED'}</Text>
          </View>
          <Text style={{ color: '#fff', fontWeight: '700', flex: 1 }} numberOfLines={1}>
            {title}
          </Text>
        </View>
        <Text style={{ color: '#D1D5DB', marginTop: 6 }}>
          {sent} frames sent{problem ? ` · ${problem}` : ''}
        </Text>
      </SafeAreaView>
      <SafeAreaView style={{ position: 'absolute', bottom: 0, left: 0, right: 0, padding: 16, flexDirection: 'row', gap: 10 }}>
        <Pressable onPress={() => setLive(!live)} style={{ flex: 1, backgroundColor: '#ffffffdd', borderRadius: 12, paddingVertical: 14, alignItems: 'center' }}>
          <Text style={{ fontWeight: '900', color: colors.text }}>{live ? 'Pause' : 'Go live'}</Text>
        </Pressable>
        <Pressable onPress={() => router.back()} style={{ flex: 1, backgroundColor: '#DC2626', borderRadius: 12, paddingVertical: 14, alignItems: 'center' }}>
          <Text style={{ fontWeight: '900', color: '#fff' }}>Stop</Text>
        </Pressable>
      </SafeAreaView>
    </View>
  );
}
