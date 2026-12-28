import { redirect } from 'next/navigation';
import { app } from './app';
import type { Song } from './contract';
import { isAppError } from './core/errors';

/** Every page but the first run needs a provider that passed its test. */
export function needSetup() {
  if (app().store.setup() !== 'done') redirect('/welcome');
}

/** A song of the Studio, or null when it is not there. */
export function songAt(id: string): Song | null {
  try {
    return app().studio.state(id);
  } catch (error) {
    if (isAppError(error)) return null;
    throw error;
  }
}
