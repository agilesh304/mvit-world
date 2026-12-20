import type { ComponentProps } from 'react';
import type { StaticCollider } from 'bvhecctrl';

type ColliderBVH = NonNullable<ComponentProps<typeof StaticCollider>['BVHOptions']>;

/**
 * The BVH every `StaticCollider` builds: bvhecctrl's own defaults, with the leaf size under the name its three-mesh-bvh (0.9+) reads.
 * bvhecctrl's default object still says `maxLeafTris`, which logs "MeshBVH: maxLeafTris option has been deprecated" once per
 * collider. Pass this as `BVHOptions` to every StaticCollider (verify checks); one module-level object, so no collider rebuilds.
 */
export const BVH_OPTIONS: ColliderBVH & { targetLeafSize: number } = {
  strategy: 2, // SAH, as bvhecctrl's default
  verbose: false,
  setBoundingBox: true,
  maxDepth: 40,
  indirect: false,
  targetLeafSize: 10,
};
