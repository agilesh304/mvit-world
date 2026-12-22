"""
Optional (USE_BLENDER_CYCLES in config.py): two seconds of glass snowflakes close to the lens, ray traced in Blender's Cycles on the GPU, as a
loop of clear pictures that encode.py lays over the film. Run by Python it fetches Blender and starts itself again inside it.

  python cycles_snow.py --out cycles
"""
import os
import subprocess
import sys

FRAMES, SIZE, SAMPLES = 120, (540, 960), 32
URL = 'https://download.blender.org/release/Blender4.2/blender-4.2.0-linux-x64.tar.xz'


def outside():
    out = os.path.abspath(sys.argv[sys.argv.index('--out') + 1])
    os.makedirs(out, exist_ok=True)
    if len([f for f in os.listdir(out) if f.endswith('.png')]) >= FRAMES:
        return print('  the glass snow is there already')
    home = '/content/blender'
    if not os.path.exists(f'{home}/blender'):
        os.makedirs(home, exist_ok=True)
        subprocess.run(f'apt-get -qq install -y libxi6 libxrender1 libxkbcommon0 libsm6 libxxf86vm1 libxfixes3 libgl1 >/dev/null; curl -sL {URL} | tar xJ --strip-components=1 -C {home}', shell=True, check=True)
    subprocess.run([f'{home}/blender', '-b', '--factory-startup', '-P', os.path.abspath(__file__), '--', out], check=True)


def inside(out):
    import math
    import random

    import bpy
    from mathutils import Vector
    random.seed(24)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for kind in ('OPTIX', 'CUDA'):
        try:
            prefs.compute_device_type = kind
            prefs.get_devices()
            gpus = [d for d in prefs.devices if d.type == kind]
            for d in prefs.devices:
                d.use = d.type == kind
            if gpus:
                scene.cycles.device = 'GPU'
                break
        except TypeError:
            continue
    scene.cycles.samples = SAMPLES
    scene.cycles.use_denoising = True
    scene.cycles.film_transparent_glass = True
    scene.render.film_transparent = True
    scene.render.use_motion_blur = True
    scene.render.resolution_x, scene.render.resolution_y = SIZE
    scene.render.fps, scene.frame_start, scene.frame_end = 60, 1, FRAMES
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.filepath = os.path.join(out, 'flake_')
    scene.view_settings.view_transform = 'Standard'

    # one flake: six arms with two barbs each, a thin plate
    verts, faces = [], []

    def bar(ax, ay, bx, by, w, z=0.012):
        n = len(verts)
        d = math.hypot(bx - ax, by - ay)
        ox, oy = -(by - ay) / d * w, (bx - ax) / d * w
        verts.extend((x, y, s) for s in (-z, z) for x, y in ((ax - ox, ay - oy), (ax + ox, ay + oy), (bx + ox * 0.5, by + oy * 0.5), (bx - ox * 0.5, by - oy * 0.5)))
        faces.extend(tuple(n + i for i in f) for f in ((3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)))
    for k in range(6):
        a = k * math.pi / 3
        bar(0, 0, math.cos(a), math.sin(a), 0.07)
        for r, long in ((0.45, 0.36), (0.72, 0.22)):
            for side in (-1, 1):
                b = a + side * math.pi / 3
                bar(math.cos(a) * r, math.sin(a) * r, math.cos(a) * r + math.cos(b) * long, math.sin(a) * r + math.sin(b) * long, 0.045)
    mesh = bpy.data.meshes.new('flake')
    mesh.from_pydata(verts, [], faces)
    ice = bpy.data.materials.new('ice')
    ice.use_nodes = True
    skin = ice.node_tree.nodes['Principled BSDF']
    skin.inputs['Transmission Weight'].default_value = 1
    skin.inputs['IOR'].default_value = 1.31
    skin.inputs['Roughness'].default_value = 0.06
    skin.inputs['Base Color'].default_value = (0.93, 0.97, 1, 1)
    mesh.materials.append(ice)

    # the lens looks along +y; the box they fall through is as high as a loop is long, so the last picture meets the first
    high, linear = 5.2, []
    for i in range(46):
        o = bpy.data.objects.new(f'flake{i}', mesh)
        scene.collection.objects.link(o)
        deep = random.uniform(1.4, 4.8)
        o.scale = [random.uniform(0.030, 0.062)] * 3
        x, z = random.uniform(-0.34, 0.34) * deep, random.uniform(0, high)
        turn = [random.uniform(0, 6.28) for _ in range(3)]
        for frame, k in ((1, 0), (FRAMES + 1, 1)):
            o.location = (x + 0.25 * k, deep, high / 2 - z - high * k)
            o.rotation_euler = (turn[0], turn[1] + k * 2 * math.pi, turn[2])
            o.keyframe_insert('location', frame=frame)
            o.keyframe_insert('rotation_euler', frame=frame)
        linear += o.animation_data.action.fcurves[:]
        # its double one box higher follows it in
        twin = o.copy()
        twin.animation_data_clear()
        scene.collection.objects.link(twin)
        for frame, k in ((1, 0), (FRAMES + 1, 1)):
            twin.location = (x + 0.25 * k - 0.25, deep, high * 1.5 - z - high * k)
            twin.rotation_euler = (turn[0], turn[1] + k * 2 * math.pi, turn[2])
            twin.keyframe_insert('location', frame=frame)
            twin.keyframe_insert('rotation_euler', frame=frame)
        linear += twin.animation_data.action.fcurves[:]
    for c in linear:
        for p in c.keyframe_points:
            p.interpolation = 'LINEAR'

    def lamp(place, size, power, tint):
        light = bpy.data.lights.new('lamp', 'AREA')
        light.size, light.energy, light.color = size, power, tint
        o = bpy.data.objects.new('lamp', light)
        o.location = place
        o.rotation_euler = (Vector((0, 3.5, 0)) - o.location).to_track_quat('-Z', 'Y').to_euler()
        scene.collection.objects.link(o)
    lamp((-3, 6.5, -1.5), 2.5, 260, (1, 0.72, 0.38))   # the tower's windows
    lamp((3, 5.5, 3), 2, 150, (0.62, 0.78, 1))         # the evening sky
    lamp((0.5, -1, 1.5), 1, 26, (1, 0.93, 0.82))
    world = bpy.data.worlds.new('evening')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (0.03, 0.06, 0.16, 1)
    scene.world = world
    eye = bpy.data.cameras.new('eye')
    eye.lens, eye.sensor_fit, eye.sensor_height = 35, 'VERTICAL', 36
    eye.dof.use_dof, eye.dof.focus_distance, eye.dof.aperture_fstop = True, 3.4, 1.2
    o = bpy.data.objects.new('eye', eye)
    o.rotation_euler = (math.pi / 2, 0, 0)
    scene.collection.objects.link(o)
    scene.camera = o
    bpy.ops.render.render(animation=True)


if __name__ == '__main__':
    inside(sys.argv[-1]) if 'bpy' in sys.modules else outside()  # Blender has it loaded before it runs a script
