import { loader } from '@monaco-editor/react';

// By default `@monaco-editor/react` downloads Monaco from cdn.jsdelivr.net.
// Serve it from our own server instead; files are put there by the `copyassets:monaco` script.
// Runs on import, so the path is always set before the first editor asks for Monaco.
loader.config({ paths: { vs: `${process.env.PUBLIC_URL}/monaco-editor/vs` } });

/** Downloads Monaco ahead of time. Safe to call repeatedly: the loader fetches it only once. */
export const preloadMonaco = (): void => {
  loader.init().catch((error: unknown) => {
    console.error('Failed to preload Monaco editor', error);
  });
};
