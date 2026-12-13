"""blender -b -t 2 -P stadium.py -- /path/to/exports"""
import bpy, math, json, sys, pathlib
from mathutils import Vector
out=pathlib.Path(sys.argv[sys.argv.index('--')+1])
out.mkdir(exist_ok=True,parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
palette={'Shell':(0.6,0.73,0.84),'Truss':(.09,.14,.21),'Gold':(.95,.56,.16),'Light':(.78,.95,1),'Seats':(.04,.11,.23),'Grass':(.035,.23,.10),'Paint':(.92,.97,1)}
materials={}
for name,color in palette.items():
 m=bpy.data.materials.new(name);m.diffuse_color=(*color,1);m.use_nodes=True
 bs=m.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=(*color,1)
 if name=='Light':
  bs.inputs['Emission Color'].default_value=(*color,1);bs.inputs['Emission Strength'].default_value=4
 materials[name]=m
verts=[];faces=[];ids=[]
def beam(a,b,w,d,mat):
 a,b=Vector(a),Vector(b);v=(b-a).normalized()
 u=v.cross(Vector((0,0,1)) if abs(v.z)<.98 else Vector((1,0,0))).normalized()
 t=v.cross(u);i=len(verts)
 for p in [a,b]:
  for j,k in [(-1,-1),(1,-1),(1,1),(-1,1)]:
   verts.append(tuple(p+u*(j*w/2)+t*(k*d/2)))
 for f in [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]:
  faces.append([i+n for n in f]);ids.append(list(palette).index(mat))
def finish(name):
 mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update()
 for mat in materials.values():mesh.materials.append(mat)
 for p,i in zip(mesh.polygons,ids):p.material_index=i
 obj=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(obj)
 verts.clear();faces.clear();ids.clear()
 return obj
# Four metre cantilever module. Local -Y is the back of the stand.
def arch(i):return (-4.9-i*1.35,8.05+.62*math.sin(i*math.pi/6)-.08*i)
for j in range(6):
 y,z=arch(j);yy,zz=arch(j+1)
 beam((0,y,z),(0,yy,zz),4,.13,'Shell')
 for x in [-1.94,1.94]:
  beam((x,y,z-.15),(x,yy,zz-.15),.09,.11,'Truss')
  beam((x,y,z-.77),(x,yy,zz-.77),.08,.08,'Truss')
  beam((x,y,z-(.15 if j%2 else .77)),(x,yy,zz-(.77 if j%2 else .15)),.06,.06,'Gold')
 beam((-2,y,z-.2),(2,y,z-.2),.09,.09,'Truss')
beam((-2,-4.9,7.74),(2,-4.9,7.74),.15,.43,'Truss')
beam((-2,-4.8,7.6),(2,-4.8,7.6),.09,.085,'Gold')
for i in range(5):
 x=-1.8+i*.75;beam((x,-4.76,7.83),(x+.57,-4.76,7.83),.14,.16,'Light')
beam((0,-12,0),(0,-12.5,7.6),.32,.38,'Truss')
for x in [-1.9,1.9]:beam((0,-12,4),(x,-11,7.2),.17,.17,'Shell')
bay=finish('Dynasty_Canopy')
# Serialize the exact Blender triangles in Three.js coordinates.
mesh=bay.data;mesh.calc_loop_triangles()
payload={name:{'v':[],'i':[]} for name in list(palette)[:4]}
for name,part in payload.items():
 remap={}
 for tr in mesh.loop_triangles:
  if mesh.materials[tr.material_index].name!=name:continue
  for v in tr.vertices:
   if v not in remap:
    remap[v]=len(remap);x,y,z=mesh.vertices[v].co
    part['v'].extend([round(n,4) for n in (x,z,-y)])
   part['i'].append(remap[v])
(out/'canopy.js').write_text('// Generated in Blender by online/art/stadium.py\nexport default '+json.dumps(payload,separators=(',',':'))+';\n')
for side in range(4):
 length=32 if side%2 else 50;depth=50 if side%2 else 32
 angle=side*math.pi/2
 def locate(obj,x,y):
  obj.location=(x*math.cos(angle)-y*math.sin(angle),x*math.sin(angle)+y*math.cos(angle),0)
  obj.rotation_euler.z=angle
 n=math.ceil((length+2)/4)
 for i in range(n):
  o=bay.copy();bpy.context.collection.objects.link(o);o.scale.x=(length+2)/4/n
  locate(o,(i+.5-n/2)*(length+2)/n,-depth/2-2.4)
 for tier in range(2):
  for r in range(6):
   y=-.9-tier*5.9-r*.79;z=.3+tier*3.25+r*.4
   beam((-length/2-1,y,z),(length/2+1,y,z),.85,.54,'Seats')
  beam((-length/2-1,-5.8-tier*5.9,3+tier*3.25),(length/2+1,-5.8-tier*5.9,3+tier*3.25),.1,.28,'Gold')
 locate(finish('Grandstand'),0,-depth/2-2.4)
bpy.data.objects.remove(bay,do_unlink=True)
beam((-27,0,-.12),(27,0,-.12),35,.22,'Grass')
for x in [-25,0,25]:beam((x,-16,.02),(x,16,.02),.09,.03,'Paint')
for y in [-16,16]:beam((-25,y,.02),(25,y,.02),.09,.03,'Paint')
for i in range(48):
 def pt(j):return (4*math.cos(j*math.pi/24),4*math.sin(j*math.pi/24),.02)
 beam(pt(i),pt(i+1),.09,.03,'Paint')
for s in [1,-1]:
 for y in [-8.6,8.6]:beam((s*25,y,.02),(s*17.5,y,.02),.09,.03,'Paint')
 beam((s*17.5,-8.6,.02),(s*17.5,8.6,.02),.09,.03,'Paint')
 for y in [-1.8,1.8]:beam((s*25,y,0),(s*25,y,2.1),.1,.1,'Paint')
 beam((s*25,-1.8,2.1),(s*25,1.8,2.1),.1,.1,'Paint')
finish('Pitch')
bpy.ops.export_scene.fbx(filepath=str(out/'DynastyArena.fbx'),object_types={'MESH'},add_leaf_bones=False,bake_anim=False)
bpy.ops.export_scene.gltf(filepath=str(out/'DynastyArena.glb'),export_format='GLB')
bpy.ops.object.light_add(type='SUN',location=(0,0,25));bpy.context.object.data.energy=2.2;bpy.context.object.rotation_euler=(.42,.3,.6)
bpy.ops.object.camera_add(location=(39,-54,43));cam=bpy.context.object;cam.rotation_euler=(-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.lens=32;bpy.context.scene.camera=cam
bpy.ops.wm.save_as_mainfile(filepath=str(out/'DynastyArena.blend'))
