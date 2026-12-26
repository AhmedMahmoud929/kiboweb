import { redirect } from 'next/navigation';
import { app } from './app';

/** Every page but the first run needs a provider that passed its test. */
export function needSetup() {
  if (app().store.setup() !== 'done') redirect('/welcome');
}
