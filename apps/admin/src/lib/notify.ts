import { alert, ask as askDialog } from '../components/dialog';

/** Message that works in the browser and on phones (React Native's Alert does nothing on web). */
export function say(title: string, message?: string) {
  alert(title, message);
}

/** Yes/no question that works in the browser and on phones. */
export function ask(title: string, message: string, yes: string): Promise<boolean> {
  return askDialog(title, message, yes, 'No');
}
