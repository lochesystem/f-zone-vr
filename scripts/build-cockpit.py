"""blender -b -t 4 -P scripts/build-cockpit.py
Optional editable project: set FZONE_BLEND to an absolute .blend path.
Dimensions in metres, expressed in pilot coordinates (+Y up, -Z forward).
"""
import bpy, bmesh, os
from math import sin, cos, pi, tau
from mathutils import Vector, Matrix
from collections import defaultdict
from pathlib import Path

bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
groups=defaultdict(list)
group='Cell'
origin=Vector((0,0,0))
basis=Matrix.Identity(3)

def material(name,hexcode,metal,rough,light=0):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    c=tuple(((int(hexcode[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4))+(1.,)
    m.diffuse_color=c
    p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=c
    p.inputs['Metallic'].default_value=metal
    p.inputs['Roughness'].default_value=rough
    if light:
        p.inputs['Emission Color'].default_value=c
        p.inputs['Emission Strength'].default_value=light
    return m

carbon=material('Weave','202537',.42,.34)
rubber=material('Elastomer','10131D',.12,.63)
gun=material('Gunmetal','495269',.78,.26)
steel=material('Machined','BCCAD9',.86,.19)
paint=material('Enamel','009399',.5,.18)
ivory=material('Ceramic','EEF2EF',.29,.23)
led=material('Optic','22EAFF',.23,.2,1.6)
amber=material('Switch','FF613B',.24,.22,.92)

def frame(pos=(0,0,0),rx=0,ry=0,rz=0):
    global origin,basis
    origin=Vector(pos)
    basis=Matrix.Rotation(rx,3,'X')@Matrix.Rotation(ry,3,'Y')@Matrix.Rotation(rz,3,'Z')

def build(name,verts,faces,mat,bevel=0,smooth=False):
    points=[origin+basis@Vector(v) for v in verts]
    me=bpy.data.meshes.new(name)
    me.from_pydata([(x,-z,y) for x,y,z in points],[],faces)
    me.materials.append(mat)
    bm=bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    if bevel:
        bmesh.ops.bevel(bm,geom=list(bm.edges),offset=bevel,segments=1,affect='EDGES',clamp_overlap=True)
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(me)
    bm.free()
    me.update()
    if smooth:
        for p in me.polygons:p.use_smooth=len(p.vertices)==4
    ob=bpy.data.objects.new(name,me)
    scene.collection.objects.link(ob)
    groups[group].append(ob)

def loft(name,loops,m,b=0,smooth=False):
    n=len(loops[0])
    last=(len(loops)-1)*n
    faces=[(i+j,i+(j+1)%n,i+n+(j+1)%n,i+n+j) for i in range(0,last,n) for j in range(n)]
    faces.extend([list(range(n)),list(range(last,last+n))])
    build(name,sum(loops,[]),faces,m,b,smooth)

def panel(name,outline,z,depth,m,b=0):
    loft(name,[[(x,y,t) for x,y in outline] for t in (z-depth/2,z+depth/2)],m,b)

def box(name,p,size,m,b=0,c=0):
    x,y,z=p
    w,h,d=size
    a=w/2
    v=h/2
    shape=[(-a,-v),(a,-v),(a,v),(-a,v)] if not c else [
      (-a+c,-v),(a-c,-v),(a,-v+c),(a,v-c),(a-c,v),(-a+c,v),(-a,v-c),(-a,-v+c)]
    panel(name,[(x+dx,y+dy) for dx,dy in shape],z,d,m,b)

def pipe(name,points,r,m,n=8):
    path=list(map(Vector,points))
    loops=[]
    for i,q in enumerate(path):
        axis=(path[min(i+1,len(path)-1)]-path[max(0,i-1)]).normalized()
        u=axis.orthogonal().normalized() if not i else (u-u.dot(axis)*axis).normalized()
        v=u.cross(axis)
        loops.append([q+r*(u*cos(t*tau/n)+v*sin(t*tau/n)) for t in range(n)])
    loft(name,loops,m,0,True)

def boss(name,x,y,profile,m,n=24):
    loft(name,[[(x+r*cos(i*tau/n),y+r*sin(i*tau/n),z) for i in range(n)] for z,r in profile],m,0,True)

# Continuous structural tub with sealed lower corners, front bulkhead and rear seat.
box('Undertray',(0,.085,-.28),(1.67,.11,2.44),carbon)
box('Firewall',(0,.395,-1.37),(1.65,.64,.2),gun,.015)
box('Pressure bulkhead',(0,.76,.82),(1.65,1.36,.14),carbon,.022)
box('Seat back',(0,.69,.62),(.62,.85,.18),rubber,.023,.09)
box('Head restraint',(0,1.19,.65),(.37,.31,.17),carbon,.016,.055)
box('Cushion',(0,.24,.23),(.58,.19,.72),rubber,.03)
for i in range(6):
    box('Quilted seat pad',(0,.337,-.044+.093*i),(.417,.033,.086),carbon,.009)
for s in [-1,1]:
    box('Seat bolster',(s*.252,.332,.226),(.092,.102,.641),rubber,.022)
    box('Seat piping',(s*.224,.373,.226),(.008,.009,.592),paint,.002)
box('Central keel',(0,.178,-.72),(.134,.096,1.14),gun,.014)
box('Keel insert',(0,.229,-.72),(.082,.009,1.055),carbon,.003)
for s in [-1,1]:
    box('Inner sill',(s*.753,.425,-.29),(.15,.68,2.32),carbon,.018)
    box('Shoulder bolster',(s*.375,.643,.54),(.16,.85,.34),paint,.024,.06)
    box('Padding',(s*.36,.65,.361),(.128,.705,.076),rubber,.015,.044)
    box('Anti-slip mat',(s*.28,.151,-.655),(.379,.024,1.11),rubber,.005)
    for j in range(13):
        box('Tread',(s*.275,.17,-.215-j*.074),(.31,.014,.022),gun,.003)
    for x in [.095,.48]:
        box('Floor rail',(s*x,.17,-.675),(.033,.05,1.16),steel,.006)
        box('Recess',(s*x,.195,-.675),(.015,.004,1.09),carbon)
    box('Floor guide',(s*.517,.19,-.68),(.011,.012,1.13),led)
    frame((s*.243,.311,-1.048),-.53)
    box('Foot brace',(0,0,0),(.206,.26,.05),steel,.006,.028)
    for j in range(5):box('Grip strip',(0,.08-j*.04,.026),(.16,.018,.011),rubber)
    frame()
    box('Knee well',(s*.624,.381,-.32),(.204,.47,1.96),gun,.023)
    box('Door insert',(s*.536,.424,-.299),(.076,.29,1.52),carbon,.015)
    box('Recessed light',(s*.492,.492,-.34),(.012,.01,1.32),led)
    box('Armrest',(s*.634,.632,-.26),(.245,.115,1.57),rubber,.024)
    box('Lacquered sill',(s*.731,.748,-.312),(.176,.097,1.69),paint,.018)
    box('Reveal',(s*.646,.745,-.312),(.013,.02,1.52),steel,.003)
    frame((s*.592,.687,-.355),-1.38,0,0)
    box('Switch tray',(0,0,0),(.145,.382,.038),gun,.005,.019)
    for j in range(5):
        y=-.142+j*.071
        box('Rocker',(0,y,.028),(.094,.052,.035),rubber,.006)
        box('Indicator',(0,y+.011,.047),(.051,.007,.005),amber if j==1 else led)
    frame()
# One continuous, gently swept dashboard under all three instruments.
rows=[(-.805,-.6,.79),(-.68,-.82,.835),(-.32,-1.021,.82),(0,-1.08,.79),(.32,-1.021,.82),(.68,-.82,.835),(.805,-.6,.79)]
for name,profile,m,b in [
 ('Crash pad',[(-.31,-.34),(.095,-.34),(.132,-.245),(.103,-.074),(.02,.042),(-.31,.061)],carbon,.014),
 ('Dash reveal',[(.105,-.172),(.148,-.172),(.148,-.129),(.108,-.129)],paint,.005),
 ('Lower pinstripe',[(.133,-.193),(.147,-.193),(.147,-.185),(.133,-.185)],led,0)]:
    loft(name,[[(x,h+y,z+d) for d,y in profile] for x,z,h in rows],m,b)
# Display faces at local z=0, same rigid transforms as ASTRA_DISPLAYS.
for side in [0,1,-1]:
    if side==0:
        frame((0,.943,-.79),-.22)
        w,h=.46,.23
    else:
        frame((side*.528,.87,-.807),-.32,-side*.35)
        w,h=.31,.22
    for z,d,extra,c,m in [(-.112,.166,.12,.058,paint),(-.046,.047,.091,.043,steel),(-.025,.031,.079,.037,gun),(-.011,.018,.049,.022,rubber)]:
        box('Instrument surround',(0,0,z),(w+extra,h+extra,d),m,.003,c)
    box('Sun shade',(0,h*.5+.051,-.027),(w+.012,.018,.116),carbon,.005)
    box('Edge light',(0,h*.5+.044,.03),(w*.64,.004,.006),led)
    for s in [-1,1]:
        for t in [-1,1]:
            boss('Fastener',s*(w/2+.029),t*(h/2-.008),[(-.012,.009),(-.004,.008)],steel,8)
            boss('Hex',s*(w/2+.029),t*(h/2-.008),[(-.005,.004),(-.002,.004)],rubber,6)
    for j in range(5):
        x=(j-2)*w*.157
        box('Softkey',(x,-h*.5-.029,.001),(.036,.015,.019),carbon,.002)
        box('Legend',(x,-h*.5-.029,.012),(.016,.003,.002),led if j==0 else steel)
# Fixed bearing and bellows run into the panel. The steering shaft overlaps both ends.
frame()
box('Steering pedestal',(0,.44,-.897),(.31,.55,.386),carbon,.019,.051)
for s in [-1,1]:
    pipe('Brace',[(s*.16,.25,-.918),(s*.16,.53,-.82),(s*.073,.788,-.61)],.026,gun)
    pipe('Inlay',[(s*.138,.285,-.745),(s*.138,.524,-.747),(s*.064,.781,-.58)],.005,led)
frame((0,.86,-.39),-.39)
boss('Steering column',0,0,[(-.54,.083),(-.355,.082),(-.19,.071),(-.068,.069)],carbon)
boss('Bearing',0,0,[(-.169,.084),(-.11,.084),(-.103,.075)],paint)
for i in range(6):
    z=-.212-i*.029
    boss('Bellows',0,0,[(z-.021,.079),(z-.015,.089),(z,.08)],rubber,16)
boss('Lock collar',0,0,[(-.098,.074),(-.077,.074),(-.07,.065)],steel)
boss('Running light',0,0,[(-.107,.076),(-.098,.076)],led)
# Moving assembly. Its centre is exactly the mount origin, not the vehicle origin.
frame()
group='Yoke'
boss('Spindle',0,0,[(-.205,.046),(-.03,.046),(-.022,.069)],gun)
for s in [-1,1]:
    def plate(n,p,z,d,m,b=.003):
        panel(n,[(s*x,y) for x,y in p],z,d,m,b)
    plate('Forged spoke',[(.024,.042),(.134,.041),(.174,.08),(.227,.073),(.232,-.077),(.19,-.095),(.13,-.056),(.03,-.061)],-.007,.057,carbon,.006)
    plate('Enamel brow',[(.05,.04),(.136,.04),(.175,.077),(.219,.072),(.217,.054),(.182,.06),(.141,.028),(.05,.026)],.025,.014,paint)
    plate('Bridge',[(.044,-.022),(.127,-.025),(.18,-.066),(.165,-.076),(.122,-.05),(.043,-.046)],.025,.012,steel)
    plate('Lower spar',[(.018,-.045),(.091,-.126),(.185,-.14),(.245,-.084),(.226,-.066),(.172,-.115),(.097,-.104),(.055,-.031)],-.013,.035,paint)
    pipe('Blade',[(s*.055,-.065,.006),(s*.098,-.117,.006),(s*.175,-.128,.006),(s*.222,-.087,.006)],.003,led,6)
    x=s*.235
    pipe('Leather grip',[(x,-.104,0),(x,.104,0)],.029,rubber,18)
    for t in [-1,1]:
        pipe('Ceramic tip',[(x,t*.081,0),(x,t*.103,0)],.034,ivory,16)
        pipe('End cap',[(x,t*.103,0),(x,t*.109,0)],.029,gun,16)
    for j in range(4):
        box('Drive light',(s*(.088+j*.013),.006,.024),(.008,.015,.008),led if j<3 else amber,.001)
    for y,m in [(.036,led),(-.019,amber)]:
        boss('Knurled ring',s*.173,y,[(.018,.023),(.031,.023),(.034,.02)],gun,16)
        boss('Key cap',s*.173,y,[(.033,.016),(.037,.016),(.041,.012)],m,16)
boss('Hub',0,0,[(-.054,.072),(.018,.079),(.029,.072)],gun,12)
boss('Polished lip',0,0,[(.028,.067),(.035,.065)],steel,36)
boss('Illuminated ring',0,0,[(.034,.06),(.038,.06)],led,36)
boss('Medallion',0,0,[(.037,.056),(.043,.052)],carbon,36)
for s in [-1,1]:
    plate('Delta',[(0,.037),(.036,-.026),(.018,-.024),(0,.004)],.046,.005,ivory,.001)
box('Index',(0,.07,.025),(.009,.019,.012),led,.001)
# Per-hull swept canopy arches and console air intakes.
for i,(width,top,rake,r,num) in enumerate([
 (.77,1.91,-.87,.034,5),(.85,1.79,-.655,.026,3),(.81,1.97,-.96,.048,7),
 (.72,1.91,-.77,.028,4),(.79,1.84,-.87,.036,6)]):
    group='Cowl'+str(i)
    for s in [-1,1]:
        path=[(s*.744,.745,-.745),(s*.718,.99,-.965),(s*width,1.34,rake),
              (s*(width+.021),top-.195,-.445),(s*.68,top,.03),(s*.64,top-.08,.45),(s*.694,1.33,.693),(s*.68,.68,.68)]
        pipe('Canopy',path,r,paint,12)
        for sign,m in [(1,steel),(-1,led)]:
            pipe('Edge trim',[(x-s*r*.83,y,z+sign*r*.49) for x,y,z in path],r*.142,m,6)
        if i in (2,3):pipe('Secondary bow',[(x+s*.042,y,z+.1) for x,y,z in path],r*.45,gun)
        frame((s*.35,.823,-.928),-.29,-s*.375)
        box('Vent',(0,0,0),(.093,.209,.11),gun,.006,.021)
        box('Intake',(0,0,.059),(.07,.184,.012),rubber,.002,.014)
        for j in range(num):
            box('Fin',(0,(j-(num-1)*.5)*.16/num,.069),(.065,.008,.022),steel,.001)
        frame()

if os.getenv('FZONE_BLEND'):
    for key,obs in groups.items():
        for ob in obs:
            if key=='Yoke':
                ob.rotation_euler.x=-.39
                ob.location=(0,.39,.86)
            if key.startswith('Cowl') and key!='Cowl0':ob.hide_set(True)
    bpy.ops.wm.save_as_mainfile(filepath=os.environ['FZONE_BLEND'],compress=True)
for key,obs in groups.items():
    bpy.ops.object.select_all(action='DESELECT')
    for ob in obs:
        ob.hide_set(False)
        ob.location=(0,0,0)
        ob.rotation_euler=(0,0,0)
        ob.select_set(True)
    bpy.context.view_layer.objects.active=obs[0]
    bpy.ops.object.join()
    ob=bpy.context.object
    ob.name=key
    ob.data.calc_loop_triangles()
    print(key,len(ob.data.loop_triangles))
out=Path(__file__).resolve().parents[1]/'public/models/cockpit.glb'
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_yup=True,export_animations=False,export_texcoords=False)
