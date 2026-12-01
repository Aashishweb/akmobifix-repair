import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Alert } from 'react-native';

import { MEDIA_BUCKET, supabase } from './supabase';

/** Takes or picks a photo, shrinks it and uploads it. Returns the storage path, or null. */
export async function addPhoto(folder: string, fromCamera: boolean): Promise<string | null> {
  const perm = fromCamera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    Alert.alert('Permission needed', 'Allow access to add a photo.');
    return null;
  }
  const res = fromCamera
    ? await ImagePicker.launchCameraAsync({ quality: 0.8 })
    : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
  if (res.canceled || !res.assets?.[0]) return null;
  const small = await manipulateAsync(res.assets[0].uri, [{ resize: { width: 1080 } }], { compress: 0.7, format: SaveFormat.JPEG });
  const body = await (await fetch(small.uri)).arrayBuffer();
  const path = `${folder}/${Date.now()}.jpg`;
  const { error } = await supabase.storage.from(MEDIA_BUCKET).upload(path, body, { contentType: 'image/jpeg' });
  if (error) {
    Alert.alert('Could not upload the photo', error.message);
    return null;
  }
  return path;
}
