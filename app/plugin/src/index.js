import { registerPlugin } from '@capacitor/core';
// open({ url }) -> { id }   run({ id, inputs }) -> { outputs }   text({ url }) -> { text }   saveMedia({ path, name, mime })   event "progress" { file, loaded, total }
export const Phone = registerPlugin('Phone');
