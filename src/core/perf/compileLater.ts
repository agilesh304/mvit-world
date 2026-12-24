import type { Object3D } from 'three';

/**
 * A mesh whose shader the first picture can do without (the main block's lobby, a second or more of compiling each on a slow machine): BootCompile
 * leaves it until everyone has arrived, then takes them one at a time in the background. Drawn before that, it compiles on the spot like any other
 */
export const compileLater = (o: Object3D): void => {
  o.userData.compiled = false;
};
export const canWait = (o: Object3D): boolean => o.userData.compiled === false && !o.visible;
/** Its shader is there: drawing it, or lending its material to another mesh, stalls nothing */
export const isCompiled = (o: Object3D): boolean => o.userData.compiled !== false;
