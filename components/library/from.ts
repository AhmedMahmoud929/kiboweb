import { createContext } from 'react';

/** The episode whose text is on the screen: words that are added there are kept as taken from it. */
export const FromEpisode = createContext<string | undefined>(undefined);
