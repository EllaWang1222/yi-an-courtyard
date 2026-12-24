import rubbingUrl from './rubbing.jpg?inline'
import { foldedSilk } from './folded-silk'
import { trimSharedFaces } from './flat-faces'
import { alignMasonry } from './masonry'
import { wardrobe, rackModel } from './robe'
import { bedding } from './bedding'
import { Observatory, deck } from './observatory'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { BoatCollision, lotusReach } from './boat-collision'
import { leafBlade } from './lotus-portrait'
import { vanityModel } from './vanity-models'
import { Footing } from './navigation'
import { readModel } from './payload'
import { surfaceMaterial } from './surface'
import { batchMeshes } from './render-batches'
import { FlowerProps } from './flower-props'
import type { DropPoint, Species } from './flower-props'
import type { Item, Locations, Vec } from './data'

const point = ([x,y,z]: Vec) => new T.Vector3(x,z,-y)
const movementKeys = new Set(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'])
const EYE_HEIGHT = 1.64
const WALK_SPEED = 2.35
const linens=new Set(['pillow_01','pillow_02','quilt_01'])
const vanityIds=new Set(['powder_01','scent_01','huadian_01','comb_01','comb_02','hairpins_01','bronze_mirror_02','lidded_box_09','lidded_box_10'])
const MAX_PITCH = Math.PI*.45
const startView = new T.Vector3(26,35,47)
const startTarget = new T.Vector3(-1,.8,-1)

// Blender coordinates: stand in a clear aisle and look across the room.
const arrivals:Record<string,[Vec,Vec]>={
  rear_center_boudoir_01:[[6.42,11.83,.451],[3.65,14.35,1.56]],
  front_right_study_room_01:[[14.35,-10.25,.371],[15.1,-6,1.43]],
  front_center_wine_tea_room_01:[[4.5,-4.68,.521],[4.5,-2.3,1.54]],
  rear_right_music_collection_room_01:[[14.55,4.85,.381],[15.2,9,1.48]],
  rear_left_gazebo_01:[[-4.42,3.95,.441],[14.8,7.55,1.13]],
  corridor_01:[[-5.73,-12.75,.331],[-5.73,-5,1.42]],
  central_waterside_pavilion_01:[[-17.05,4.38,.471],[-20,1,1.28]],
  waterside_bridge_01:[[-11.615,4.92,.747],[-17.86,3.33,1.55]],
  observation_deck_01:[[-3.45,11.65,1.961],[-5.25,15.2,3.16]]
}

// Approach the doorway from the courtyard, or follow the deck for open structures.
const entrances:Record<string,Vec>={
  rear_center_boudoir_01:[6.44,9.15,.04],
  front_right_study_room_01:[10.9,-7.42,.04],
  front_center_wine_tea_room_01:[4.5,-7.2,.04],
  rear_right_music_collection_room_01:[11.45,7.68,.04],
  rear_left_gazebo_01:[-1.3,3.92,.04],
  corridor_01:[-5.73,-9,.331],
  central_waterside_pavilion_01:[-14.8,3.33,.5],
  waterside_bridge_01:[-15.6,3.33,.5],
  observation_deck_01:[-4.6,9.2,1]
}

export class Garden {
  onTravel=()=>{}
  onSailBlocked=()=>{}
  onOverview=()=>{}
  private destinations:T.Mesh[]=[]
  private tap?:{x:number;y:number;timer:number}
  readonly scene = new T.Scene()
  readonly props=new FlowerProps(this.scene,()=>this.invalidate())
  readonly orbitCamera = new T.PerspectiveCamera(43,1,.13,180)
  readonly walkCamera = new T.PerspectiveCamera(59,1,.085,155)
  readonly renderer: T.WebGLRenderer
  readonly controls: OrbitControls
  readonly nodes = new Map<string,T.Object3D[]>()
  readonly rootNodes = new Map<string,T.Object3D[]>()
  readonly items: Map<string,Item>
  private readonly footing: Footing
  private readonly boatCollision=new BoatCollision()
  private treeDraws = new Map<string,T.Object3D[]>()
  private readonly hitTargets: T.Mesh[] = []
  private readonly hitSphere = new T.Sphere()
  private readonly cursor = new T.Vector2()
  private readonly ray = new T.Raycaster()
  private readonly sky = new T.HemisphereLight(0xf9f4e8,0x908570,1.42)
  private readonly sun = new T.DirectionalLight(0xffedcf,1.76)
  private readonly accentSources: { position:T.Vector3; color:T.Color; intensity:number }[] = []
  private readonly accents = Array.from({length:3},()=>new T.PointLight(0xffcd91,0,4.1))
  private readonly keys = new Set<string>()
  private readonly player = new T.Vector3()
  private readonly look = new T.Vector3()
  private mooringLine?:T.Mesh
  private readonly boatStart = new Map<T.Object3D,T.Vector3>()
  private readonly cachedBoxes = new Map<string,T.Box3>()
  private inputStarted=0
  private eyeHeight = EYE_HEIGHT
  private yaw = 0
  private pitch = 0
  private stickX = 0
  private stickY = 0
  private walking = false
  private sailing = false
  private night = false
  readonly observatory=new Observatory(this.scene,this.sky,this.sun)
  onBook=()=>{}
  onTable=()=>{}
  private needsRender = true
  private lastTime = 0
  private currentRoom = ''
  private slide: { position: T.Vector3; target: T.Vector3 } | null = null
  private pointer: {id:number; x:number; y:number; distance:number} | null = null
  private animation: ((time: number, cancelled?:boolean) => boolean) | null = null
  private boatReturn:Vec | null = null
  private frameRequest=0
  private graphicsLost=false
  private frameCost=0
  onSelect: (item: Item, material?:string, height?:number, partId?:string) => void = () => {}
  onPosition: () => void = () => {}
  onPropPick: (id:string)=>void = () => {}
  onRoom: (room: string) => void = () => {}
  onGraphics: (message: string) => void = () => {}

  private approachCamera?:T.PerspectiveCamera
  get camera() { return this.approachCamera??(this.walking ? this.walkCamera : this.orbitCamera) }
  get isWalking() { return this.walking }

  constructor(private readonly stage: HTMLElement, private readonly locations: Locations, items: Item[]) {
    this.footing = new Footing(locations.navigation,locations.rooms)
    this.items = new Map(items.map(item => [item.asset_id,item]))
    this.renderer = new T.WebGLRenderer({antialias:true, powerPreference:'high-performance'})
    this.renderer.outputColorSpace = T.SRGBColorSpace
    this.renderer.toneMapping = T.AgXToneMapping
    this.renderer.toneMappingExposure = 1.01
    this.scene.background = new T.Color(0xf2e7d3)
    this.sun.position.set(-13,28,26)
    this.scene.add(this.sky,this.sun,...this.accents)
    const surface = this.renderer.domElement
    stage.append(surface)
    this.orbitCamera.position.copy(startView)
    this.controls = new OrbitControls(this.orbitCamera,surface)
    this.controls.enableDamping = true
    this.controls.dampingFactor = .16
    this.controls.maxPolarAngle = Math.PI*.493
    this.controls.minDistance = 1.3
    this.controls.maxDistance = 115
    this.controls.target.copy(startTarget)
    this.controls.addEventListener('change',()=>this.invalidate())

    surface.addEventListener('pointerdown', event=>{
      if (event.button!==0) return
      if(this.travelling||this.approachCamera)this.cancelAnimation()
      this.pointer={id:event.pointerId,x:event.clientX,y:event.clientY,distance:0}
      if (this.walking) surface.setPointerCapture(event.pointerId)
      this.slide=null
      stage.focus({preventScroll:true})
    })
    surface.addEventListener('pointermove',event=>{
      const p=this.pointer
      if (!p || p.id!==event.pointerId) return
      const dx=event.clientX-p.x,dy=event.clientY-p.y
      p.distance+=Math.hypot(dx,dy)
      p.x=event.clientX
      p.y=event.clientY
      if (!this.walking) return
      this.yaw-=dx*.0026
      this.pitch=T.MathUtils.clamp(this.pitch-dy*.0025,-MAX_PITCH,MAX_PITCH)
      this.syncEye()
      this.invalidate()
    })
    surface.addEventListener('pointerup',event=>{
      const p=this.pointer
      this.pointer=null
      if (p?.id===event.pointerId && event.button===0 && p.distance<=8) this.tapScene(event.clientX,event.clientY)
    })
    surface.addEventListener('pointercancel',()=>{this.pointer=null})
    surface.addEventListener('lostpointercapture',()=>{this.pointer=null})
    window.addEventListener('keydown', event=>{
      const control=(event.target as HTMLElement | null)?.closest('dialog,select,input,button')
      const key=event.key.toLowerCase()
      if (this.stage.inert || !this.walking || !movementKeys.has(key) || control) return
      event.preventDefault()
      const idle=!this.keys.size && !this.stickX && !this.stickY
      if(idle)this.inputStarted=performance.now()
      this.keys.add(key)
      if(idle)this.move(.011)
      this.invalidate()
    })
    window.addEventListener('keyup', event=>this.keys.delete(event.key.toLowerCase()))
    window.addEventListener('blur',()=>this.clearInput())
    document.addEventListener('visibilitychange',()=>{
      if (document.hidden) { this.clearInput(); this.lastTime=0 }
      else this.invalidate()
    })
    surface.addEventListener('webglcontextlost',event=>{
      event.preventDefault()
      this.graphicsLost=true
      this.clearInput()
      this.onGraphics('图形连接已中断，正在恢复…')
    })
    surface.addEventListener('webglcontextrestored',()=>{
      this.graphicsLost=false
      this.resize()
      this.onGraphics('')
      this.invalidate()
    })
    new ResizeObserver(()=>this.resize()).observe(stage)
    this.resize()
  }

  private framing=0
  // Shift the composition without pitching the camera down at low objects.
  private setFraming(offset:number){
    this.framing=offset
    const w=Math.max(1,this.stage.clientWidth),h=Math.max(1,this.stage.clientHeight)
    if(offset)this.walkCamera.setViewOffset(w,h,0,h*offset,w,h)
    else this.walkCamera.clearViewOffset()
  }

  private resize() {
    const width=Math.max(1,this.stage.clientWidth), height=Math.max(1,this.stage.clientHeight)
    this.renderer.setPixelRatio(devicePixelRatio || 1)
    this.renderer.setSize(width,height)
    this.orbitCamera.setViewOffset(width,height,width*.035,0,width,height)
    this.walkCamera.aspect=width/height
    if(this.framing)this.setFraming(this.framing)
    this.walkCamera.updateProjectionMatrix()
    this.invalidate()
  }

  private invalidate() {
    this.needsRender=true
    if (!this.frameRequest && !document.hidden) this.frameRequest=requestAnimationFrame(this.frame)
  }

  async load(update: (percent:number)=>void) {
    const [bytes,rubbing]=await Promise.all([readModel(update),new T.TextureLoader().loadAsync(rubbingUrl)])
    rubbing.colorSpace=T.SRGBColorSpace
    rubbing.anisotropy=this.renderer.capabilities.getMaxAnisotropy()
    const gltf=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes,'')
    const used=new Set<T.Material>()
    const lotusMaterials=new Map<string,T.Material>()
    const staticMeshes:{mesh:T.Mesh;movingTree?:string}[]=[]
    // Share the boudoir's bronze, brass and cloud relief without duplicating buffers.
    const burner=gltf.scene.getObjectByName('incense_burner_04')
    if(burner)for(const id of ['incense_burner_02','incense_burner_03']){
      const original=gltf.scene.getObjectByName(id)
      if(!original?.parent)continue
      const copy=burner.clone()
      copy.position.copy(original.position)
      copy.position.y+=.004
      copy.quaternion.copy(original.quaternion)
      copy.traverse(node=>{
        node.name=node.name.replace(burner.name,id)
        node.userData.asset_id=node.userData.asset_id?.replace(burner.name,id)
        node.userData.root_asset_id=id
        node.userData.room_id=original.userData.room_id
      })
      copy.userData={...original.userData}
      original.parent.add(copy)
      original.removeFromParent()
    }
    // The grass and moss triangles share the terrain surface. Use continuous
    // meadow shading across the grid, keeping the pond shore and tree wells.
    for(const id of ['tiered_courtyard_terrain_with_pond_basin_01','west_lotus_basin_and_swing_glade_01']){
      const terrain=gltf.scene.getObjectByName(id)
      const grass=terrain?.children.find(o=>o instanceof T.Mesh && o.material.name.startsWith('Meadow'))
      if(grass instanceof T.Mesh)for(const part of terrain!.children){
        if(part instanceof T.Mesh && part.material.name.startsWith('Moss'))part.material=grass.material
      }
    }
    this.scene.add(gltf.scene)
    // Align the moored hull and canopy with the open water before measuring collisions.
    const hull=gltf.scene.getObjectByName('boat_01')
    if(hull){
      const pivot=hull.position.clone()
      const turn=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),.411)
      gltf.scene.traverse(node=>{
        if(node.userData.root_asset_id!=='boat_01')return
        if(node.userData.asset_id?.includes('mooring_line')){
          node.visible=false
          return
        }
        node.position.sub(pivot).applyQuaternion(turn).add(pivot)
        node.position.x=-21.6+(node.position.x-pivot.x)
        node.quaternion.premultiply(turn)
      })
      const path=new T.CatmullRomCurve3([
        new T.Vector3(-21.55,.32,-2.16),new T.Vector3(-20.85,.14,-2.05),new T.Vector3(-20.06,.19,-1.94)
      ])
      this.mooringLine=new T.Mesh(new T.TubeGeometry(path,24,.017,8),new T.MeshStandardMaterial({color:0x966f43}))
      this.scene.add(this.mooringLine)
    }
    // Pull the projecting shoreline rocks back to their banks, keeping the channel clear.
    gltf.scene.traverse(node=>{
      const id=node.userData.asset_id
      if(!id?.startsWith('shore_stone_'))return
      const {x,z}=node.position
      if(z<.5 && z>-6.5){
        if(x < -22)node.position.x-=.43
        else if(x < -20)node.position.x+=.43
      }
    })
    gltf.scene.updateMatrixWorld(true)
    alignMasonry(gltf.scene)
    this.stage.dataset.trimmedFaces=String(trimSharedFaces(gltf.scene))
    gltf.scene.traverse(obj=>{
      if(obj.userData.asset_id?.includes('short_mooring_line')){
        this.append(this.nodes,obj.userData.asset_id,obj)
        return
      }
      const {asset_id:id,root_asset_id:root}=obj.userData
      if (id) this.append(this.nodes,id,obj)
      if (root) this.append(this.rootNodes,root,obj)
      if (obj instanceof T.Light) {
        if(obj instanceof T.PointLight) this.accentSources.push({
          position: obj.getWorldPosition(new T.Vector3()),
          color:obj.color.clone(),intensity:Math.min(10,obj.intensity*.005),
        })
        obj.visible=false
      }
      if (!(obj instanceof T.Mesh))return
      const owner=this.ownerOf(obj)
      if(owner?.startsWith('folded_silk_') || owner==='stele_rubbing_01' &&
        (obj.userData.asset_id??obj.parent?.userData.asset_id??'').includes('_inscription_')){
        obj.visible=false
        return
      }
      if(owner?.startsWith('lotus_')){
        const specialize=(original:T.Material)=>{
          const redPetal=this.items.get(owner)?.red_lotus && /Petal/.test(original.name)
          const key=original.uuid+(redPetal?'/red':'')
          let copy=lotusMaterials.get(key)
          if(!copy){
            copy=original.clone()
            if(redPetal && copy instanceof T.MeshStandardMaterial)copy.color.multiply(new T.Color(0xf3a5ae))
            surfaceMaterial(copy)
            this.boatCollision.maskFoliage(copy)
            lotusMaterials.set(key,copy)
            used.add(copy)
          }
          return copy
        }
        obj.material=Array.isArray(obj.material)?obj.material.map(specialize):specialize(obj.material)
      }
      const materials=Array.isArray(obj.material)?obj.material:[obj.material]
      if(materials.some(m=>m.userData.procedural_surface))obj.geometry.setAttribute('yianCoord',obj.geometry.getAttribute('position'))
      for(const material of materials){
        if(used.has(material))continue
        surfaceMaterial(material)
        used.add(material)
      }
      if(owner && (vanityIds.has(owner)||linens.has(owner)||wardrobe.has(owner))){obj.visible=false;return}
      this.observatory.register(obj)
      if(owner && /^(central_waterside_pavilion_01|waterside_bridge_01|shore_stone_|garden_stone_|mooring_post_|stepping_stones_)/.test(owner))
        this.boatCollision.addObstacle(obj)
      if(owner==='boat_01' && (id==='boat_01' || !id && this.ownerOf(obj.parent)==='boat_01' && !obj.parent?.name.includes('woven_canopy')))this.boatCollision.addHull(obj)
      if (owner && this.items.has(owner)) {
        if (!obj.geometry.boundingSphere)obj.geometry.computeBoundingSphere()
        this.hitTargets.push(obj)
      }
      if(obj.parent?.userData.asset_id==='main_gate_01_open_timber_leaves_01')return
      if (owner && (owner==='boat_01' || owner==='swing_01') || Array.isArray(obj.material))return
      const movingTree=owner && this.items.get(owner)?.action==='shake_plant' ? owner : undefined
      staticMeshes.push({mesh:obj,movingTree})
    })
    const boat=this.nodes.get('boat_01')?.[0]
    if(boat)this.boatCollision.fitHull(boat.getWorldPosition(new T.Vector3()))
    const paper=new T.Mesh(new T.PlaneGeometry(.51,.51*rubbing.image.height/rubbing.image.width),
      new T.MeshStandardMaterial({map:rubbing,roughness:.94}))
    paper.rotation.y=-Math.PI/2
    paper.position.set(14.519,1.14,-5.007)
    paper.userData.asset_id='stele_rubbing_01'
    this.scene.add(paper)
    paper.geometry.computeBoundingSphere()
    this.hitTargets.push(paper)
    const silk=foldedSilk(this.assetBox('folded_silk_01'))
    this.scene.add(silk)
    silk.updateMatrixWorld(true)
    silk.traverse(obj=>{
      if(obj instanceof T.Mesh){
        obj.geometry.computeBoundingSphere()
        this.hitTargets.push(obj)
        staticMeshes.push({mesh:obj})
      }
    })
    for(const id of [...vanityIds,...linens,...wardrobe]){
      const bounds=this.assetBox(id)
      if(bounds.isEmpty())continue
      const model=wardrobe.has(id)?rackModel(id,this.assetBox('clothes_rack_01')):linens.has(id)?bedding(id,bounds):vanityModel(id,bounds)
      model.userData.asset_id=id
      this.scene.add(model)
      model.updateMatrixWorld(true)
      model.traverse(obj=>{
        if(obj instanceof T.Mesh){
          obj.geometry.computeBoundingSphere()
          this.hitTargets.push(obj)
          staticMeshes.push({mesh:obj})
        }
      })
    }
    this.destinations=[...new Set([...staticMeshes.map(entry=>entry.mesh),...this.hitTargets])]
    this.prepareGate()
    this.treeDraws=batchMeshes(this.scene,staticMeshes).treeDraws
    const missing=[...this.items.keys()].filter(id=>!this.nodes.has(id))
    if(missing.length)throw new Error('网页模型缺少 '+missing.join('、'))
    this.updateAccents()
    this.needsRender=true
    this.draw()
    return { nodes:this.nodes.size, interactions:this.items.size }
  }

  private append(map:Map<string,T.Object3D[]>, key:string, obj:T.Object3D) {
    const entries=map.get(key)
    if(entries)entries.push(obj)
    else map.set(key,[obj])
  }

  private ownerOf(obj:T.Object3D|null): string | undefined {
    while(obj){
      const {root_asset_id,asset_id}=obj.userData
      if(root_asset_id || asset_id) return root_asset_id ?? asset_id
      obj=obj.parent
    }
  }

  private leaves:T.Group[]=[]
  private prepareGate(){
    // Each material in the export spans both doors. Keep the original
    // vertices and UVs, partitioning only the triangle indices by hinge.
    const gate=this.nodes.get('main_gate_01_open_timber_leaves_01')![0]
    const parts=gate.children.filter((o):o is T.Mesh=>o instanceof T.Mesh)
    for(const side of [-1,1]){
      const hinge=new T.Group()
      hinge.position.x=side*1.16
      gate.add(hinge)
      this.leaves.push(hinge)
      for(const part of parts){
        const geometry=part.geometry.clone()
        const index=geometry.index!
        const indices:number[]=[]
        for(let i=0;i<index.count;i+=3){
          if(geometry.attributes.position.getX(index.getX(i))*side>0)
            indices.push(index.getX(i),index.getX(i+1),index.getX(i+2))
        }
        geometry.setIndex(indices)
        const leaf=new T.Mesh(geometry,part.material)
        leaf.position.x=-hinge.position.x
        hinge.add(leaf)
        this.destinations.push(leaf)
        part.visible=false
      }
    }
    this.swingGate(0)
  }

  private swingGate(open:number){
    for(const hinge of this.leaves){
      hinge.rotation.y=Math.sign(hinge.position.x)*1.38*(1-open)
      hinge.scale.z=1+.13*(1-open)
    }
    this.invalidate()
  }

  private async transition(duration:number,step:(t:number)=>void){
    const start=performance.now()
    await new Promise<void>(resolve=>{
      const tick=(time:number)=>{
        const t=T.MathUtils.smoothstep(time-start,0,duration)
        step(t)
        this.invalidate()
        if(t<1)requestAnimationFrame(tick)
        else resolve()
      }
      requestAnimationFrame(tick)
    })
  }

  private previewing=false
  previewYard(){
    this.previewing=true
    this.controls.enablePan=false
    this.controls.minDistance=30
    this.slide=null
    this.controls.target.copy(startTarget)
    this.orbitCamera.position.copy(startView)
    this.controls.update()
    this.invalidate()
  }

  async approachGate(){
    this.controls.enabled=false
    this.previewing=false
    this.controls.enablePan=true
    this.controls.minDistance=1.3
    this.slide=null
    const camera=this.approachCamera=this.orbitCamera.clone()
    const start=camera.position.clone(),rotation=camera.quaternion.clone()
    const end=new T.Vector3(5.81,1.66,18.65)
    // From behind the courtyard, arc around it before descending outside the gate.
    const offset=start.clone().sub(startTarget)
    const azimuth=Math.atan2(offset.x,offset.z)
    if(Math.abs(azimuth)>.85){
      const radius=Math.hypot(offset.x,offset.z)
      await this.transition(550+Math.abs(azimuth)*300,t=>{
        const angle=azimuth*(1-t),r=T.MathUtils.lerp(radius,36,t)
        camera.position.set(startTarget.x+r*Math.sin(angle),T.MathUtils.lerp(start.y,24,t),startTarget.z+r*Math.cos(angle))
        camera.lookAt(startTarget)
      })
      start.copy(camera.position)
      rotation.copy(camera.quaternion)
    }
    camera.position.copy(end)
    camera.lookAt(5.81,1.43,15.15)
    const facing=camera.quaternion.clone()
    camera.clearViewOffset()
    await this.transition(1850,t=>{
      camera.position.lerpVectors(start,end,t)
      camera.quaternion.slerpQuaternions(rotation,facing,t)
      camera.fov=T.MathUtils.lerp(43,59,t)
      camera.updateProjectionMatrix()
    })
    this.approachCamera=undefined
    this.setMode(true)
    this.player.set(5.81,.02,18.65)
    this.yaw=0
    this.pitch=Math.atan2(-.23,3.5)
    this.syncEye()
  }

  hitsGate(x:number,y:number){
    this.ray.setFromCamera(new T.Vector2(x/innerWidth*2-1,1-y/innerHeight*2),this.walkCamera)
    return this.ray.intersectObjects(this.leaves,true).length>0
  }

  async openGate(){
    await this.transition(1050,t=>this.swingGate(t))
    const start=this.player.clone(),pitch=this.pitch
    const end=point(this.locations.spawn)
    await this.transition(1650,t=>{
      this.player.lerpVectors(start,end,t)
      this.pitch=pitch*(1-t)
      this.syncEye()
    })
    this.updateRoom()
  }

  private tapScene(x:number,y:number){
    if(this.rocking||this.previewing)return
    const previous=this.tap
    if(previous)clearTimeout(previous.timer)
    this.tap=undefined
    if(previous && Math.hypot(x-previous.x,y-previous.y)<18){
      this.pick(x,y,true)
      return
    }
    this.tap={x,y,timer:window.setTimeout(()=>{
      this.tap=undefined
      this.pick(x,y)
    },320)}
  }

  private travelling=false
  private zoom(value:number){
    if(this.walkCamera.zoom===value)return
    this.walkCamera.zoom=value
    this.walkCamera.updateProjectionMatrix()
  }

  viewRubbing(){
    if(!this.sailing)this.travelTo(new T.Vector3(14.519,1.14,-5.007),'stele_rubbing_01')
  }

  private travelTo(target:T.Vector3,id?:string){
    const rubbing=id==='stele_rubbing_01'
    const {x,y,z}=target
    const floor=this.footing.height(x,-z)
    const object=rubbing||floor===null||y-floor>.25
    const from=this.camera.position.clone().sub(target)
    from.y=0
    from.normalize()
    const item=this.items.get(id??'')
    const room=this.locations.rooms[item?.room_id??'']
    const boudoir=item?.room_id==='rear_center_boudoir_01'
    const bed=boudoir && /^(canopy_bed|quilt|pillow|mattress)_/.test(id??'')
    // Prefer the open aisle beside the stools. Only reachable cells are scored.
    const aisle=bed?[6.44,12.4]:id==='incense_burner_04'?[5.03,12.64]:id==='incense_burner_05'?[8.5,13.8]:null
    const inside=room?.zones.find(([a,b])=>x>=a[0]&&x<=b[0]&&-z>=a[1]&&-z<=b[1])
    this.cancelAnimation()
    this.onTravel()
    this.clearInput()
    const start:Vec=[this.player.x,-this.player.z,this.player.y]
    const path=this.footing.route(start,[x,-z,y],([px,py,h])=>{
      if(rubbing)return Math.hypot(px-14.26,py-5.007)+Math.abs(h-.381)*5
      if(aisle)return Math.hypot(px-aisle[0],py-aisle[1])+Math.abs(h-.451)*5
      const dx=px-x,dz=-py-z,d=Math.hypot(dx,dz)
      if(!object)return d+Math.abs(h-y)*2
      if(d<(boudoir ? .85 : 1.25)||d>4)return Infinity
      const outside=inside&&(px<inside[0][0]||px>inside[1][0]||py<inside[0][1]||py>inside[1][1])
      return Math.abs(d-(boudoir?1.1:1.9))+.82*(1-(dx*from.x+dz*from.z)/d)+(outside?5:0)
    })
    if(!path.length)return
    // The rubbing faces a narrow aisle. Centre the lens on the actual
    // paper rather than the nearest grid cell, keeping the camera level.
    if(rubbing){
      const end=path[path.length-1]
      const h=this.footing.height(14.23,5.007,end[2])
      const gap=Math.hypot(end[0]-14.23,end[1]-5.007)
      if(h!==null && gap>.001 && gap<.06)path.push([14.23,5.007,h])
    }
    const last=path[path.length-1]
    const yaw=this.yaw
    const angle=bed?Math.atan2(6.45-last[0],14.367-last[1]):object?Math.atan2(x-last[0],-z-last[1]):yaw
    const turn=Math.atan2(Math.sin(angle-yaw),Math.cos(angle-yaw))
    const endEye=rubbing?y-last[2]-.04:object?T.MathUtils.clamp(y-last[2]+.29,1.06,EYE_HEIGHT):EYE_HEIGHT
    const eye=bed?EYE_HEIGHT:boudoir&&object?Math.max(1.3,endEye):endEye
    const distance=Math.max(.5,Math.hypot(x-last[0],-z-last[1]))
    const framing=bed ? .13 : boudoir&&object ? T.MathUtils.clamp((eye+last[2]-y)/(2*distance*Math.tan(this.walkCamera.fov*Math.PI/360)),0,.46) : 0
    this.followPath(path,turn,eye,rubbing,{pitch:0,framing})
  }

  private followPath(path:Vec[],turn:number,endEye:number,rubbing:boolean,arrival?:{pitch:number;framing?:number;done?:()=>void}){
    const initialFrame=this.framing
    const yaw=this.yaw,pitch=this.pitch,eye=this.eyeHeight,zoom=this.walkCamera.zoom
    const lengths=[0]
    for(let i=1;i<path.length;i++)lengths.push(lengths[i-1]+Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]))
    const total=lengths[lengths.length-1]
    const duration=this.sailing?550+total*370:arrival?.done?940+total*120:650+total*108
    let elapsed=0,previous=performance.now(),segment=1
    this.travelling=true
    this.animation=(time,cancelled)=>{
      if(cancelled){this.travelling=false;return false}
      elapsed+=T.MathUtils.clamp(time-previous,0,65)
      previous=time
      const t=Math.min(1,elapsed/duration),ease=t*t*(3-2*t)
      const distance=total*ease
      // Visit each bend even when a slow frame spans multiple segments.
      while(segment<path.length){
        const a=path[segment-1],b=path[segment]
        const u=Math.min(1,(distance-lengths[segment-1])/(lengths[segment]-lengths[segment-1]))
        const dx=T.MathUtils.lerp(a[0],b[0],u)-this.player.x
        const dz=-T.MathUtils.lerp(a[1],b[1],u)-this.player.z
        const steps=Math.ceil(Math.hypot(dx,dz)/.035)
        for(let i=0;i<steps;i++)if(!this.tryStep(dx/steps,dz/steps)){
          this.travelling=false
          if(this.sailing)this.onSailBlocked()
          this.syncEye();this.updateRoom();this.onPosition()
          return false
        }
        if(u<1)break
        segment++
      }
      const rotation=arrival?.done&&!this.sailing?T.MathUtils.smoothstep(t,.28,1):ease
      this.yaw=yaw+turn*rotation
      this.pitch=T.MathUtils.lerp(pitch,arrival?.pitch??0,rotation)
      if(initialFrame||arrival?.framing)this.setFraming(T.MathUtils.lerp(initialFrame,arrival?.framing??0,rotation))
      const settle=T.MathUtils.smoothstep(t,.52,1)
      this.eyeHeight=T.MathUtils.lerp(eye,endEye,settle)
      const readingZoom=Math.min(.29,.52*this.walkCamera.aspect)
      this.zoom(T.MathUtils.lerp(zoom,rubbing ? readingZoom : 1,settle))
      this.syncEye()
      this.updateRoom()
      if(t===1){this.travelling=false;this.onPosition();arrival?.done?.()}
      return t<1
    }
    this.invalidate()
  }

  private pick(x:number,y:number,travel=false) {
    if(this.graphicsLost)return
    const bounds=this.renderer.domElement.getBoundingClientRect()
    this.cursor.set((x-bounds.left)*2/bounds.width-1,1-(y-bounds.top)*2/bounds.height)
    this.camera.updateMatrixWorld(true)
    this.ray.setFromCamera(this.cursor,this.camera)
    if(travel){
      const hit=this.ray.intersectObjects([...this.destinations,...this.props.pickMeshes],false)[0]
      if(!hit)return
      const id=this.ownerOf(hit.object)
      if(this.sailing){
        if(id==='pond_01')return this.sailTo(hit.point,false)
        if(!id||this.items.get(id)?.action!=='collect_lotus')return this.onSailBlocked()
        const target=this.nodes.get(id)?.[0]?.getWorldPosition(new T.Vector3())??hit.point
        return this.sailTo(target,true)
      }
      if(id==='stele_rubbing_01')return this.viewRubbing()
      return this.travelTo(hit.point,id)
    }
    if(this.observatory.active){
      if(this.ray.intersectObject(this.observatory.book,true).length)return this.onBook()
      if((this.nodes.get('overlook_song_table_01')??[]).some(o=>this.ray.intersectObject(o,true).length))return this.onTable()
    }
    const targets=this.hitTargets.filter(obj=>{
      const sphere=obj.geometry.boundingSphere
      return sphere && this.ray.ray.intersectsSphere(this.hitSphere.copy(sphere).applyMatrix4(obj.matrixWorld))
    })
    const hit=this.ray.intersectObjects([...targets,...this.props.pickMeshes],false)[0]
    const pickup=hit?.object.userData.flowerPickup
    if(pickup){this.onPropPick(pickup);return}
    const owner=hit && this.ownerOf(hit.object)
    const item=owner && this.items.get(owner)
    if(item){
      const mat=(hit.object as T.Mesh).material
      let part:T.Object3D|null=hit.object
      while(part && !part.userData.asset_id)part=part.parent
      this.onSelect(item,Array.isArray(mat)?mat[hit.face?.materialIndex??0]?.name:mat.name,hit.point.y,part?.userData.asset_id)
    }
  }

  // Render the original GLB meshes in isolation, reusing the main WebGL context.
  portrait(id:string,part?:string){
    const studio=new T.Scene()
    const group=new T.Group()
    const bounds=new T.Box3()
    const actual=this.hitTargets.filter(mesh=>{
      const owner=this.ownerOf(mesh)
      return owner===id||id==='canopy_bed_01'&&!!owner&&(linens.has(owner)||owner==='mattress_01')
    })
    const name=(mesh:T.Mesh)=>(mesh.material as T.Material).name
    const temp:T.BufferGeometry[]=[]
    const blades=part==='荷叶'?actual.filter(mesh=>/Foliage[015]$/i.test(name(mesh)))
      .map(mesh=>({mesh,piece:leafBlade(mesh)})).filter(entry=>entry.piece).sort((a,b)=>b.piece.area-a.piece.area):[]
    const seed=part==='莲蓬'?actual.find(mesh=>/Foliage4$/i.test(name(mesh))):undefined
    const seedBox=seed?new T.Box3().setFromObject(seed):undefined
    const podCenter=seedBox?.getCenter(new T.Vector3())
    for(const mesh of actual){
      if(part==='荷花' && !/Petal|Saffron/i.test(name(mesh)))continue
      if(part==='荷叶' && blades[0]?.mesh!==mesh)continue
      if(part==='莲蓬' && !/Foliage[024]$/i.test(name(mesh)))continue
      let geometry=mesh.geometry
      let indices=part==='荷叶'?blades[0].piece.indices:undefined
      if(part==='莲蓬' && podCenter && seedBox){
        indices=[]
        const positions=geometry.getAttribute('position'), index=geometry.index
        const vertex=new T.Vector3(),center=new T.Vector3()
        for(let i=0;i<(index?.count??positions.count);i+=3){
          const triangle=[0,1,2].map(j=>index?index.getX(i+j):i+j)
          center.set(0,0,0)
          for(const v of triangle)center.add(vertex.fromBufferAttribute(positions,v).applyMatrix4(mesh.matrixWorld))
          center.multiplyScalar(1/3)
          if(Math.hypot(center.x-podCenter.x,center.z-podCenter.z)<.078 && center.y>seedBox.max.y-.15)
            indices.push(...triangle)
        }
      }
      if(indices){
        if(!indices.length)continue
        const subset=new T.BufferGeometry()
        for(const key of ['position','normal','uv','yianCoord']){
          const attr=geometry.getAttribute(key)
          if(!attr)continue
          const values=Float32Array.from(indices.flatMap(i=>Array.from({length:attr.itemSize},(_,j)=>attr.getComponent(i,j))))
          subset.setAttribute(key,new T.BufferAttribute(values,attr.itemSize))
        }
        temp.push(subset)
        geometry=subset
      }
      const copy=new T.Mesh(geometry,mesh.material)
      copy.matrixAutoUpdate=false
      copy.matrix.copy(mesh.matrixWorld)
      group.add(copy)
      bounds.expandByObject(copy)
    }
    if(bounds.isEmpty() || this.graphicsLost)return
    const size=bounds.getSize(new T.Vector3())
    const floor=part?bounds.max.y-(part==='荷花'?.27:part==='莲蓬'?.16:.22):-Infinity
    bounds.min.y=Math.max(bounds.min.y,floor)
    group.position.copy(bounds.getCenter(new T.Vector3())).negate()
    const daylight=new T.DirectionalLight(0xfff2d8,2.1)
    daylight.position.set(3,6,4)
    studio.add(group,new T.HemisphereLight(0xfff9ed,0xb8a489,1.8),daylight)
    const scale=Math.max(.02,bounds.getSize(size).length()*.56)
    const lens=new T.OrthographicCamera(-scale*1.4,scale*1.4,scale,-scale,.001,scale*12)
    lens.position.set(.6,part==='荷叶'?.78:part?.48:vanityIds.has(id)?.78:.58,1).normalize().multiplyScalar(scale*5)
    lens.lookAt(0,0,0)
    // Fit the projected silhouette, ignoring the underwater ends of lotus stems.
    group.updateMatrixWorld(true)
    lens.updateMatrixWorld(true)
    const viewBox=new T.Box3(),vertex=new T.Vector3()
    for(const child of group.children){
      const positions=(child as T.Mesh).geometry.getAttribute('position')
      const stride=Math.max(1,Math.floor(positions.count/16000))
      for(let i=0;i<positions.count;i+=stride){
        vertex.fromBufferAttribute(positions,i).applyMatrix4(child.matrixWorld)
        if(vertex.y-group.position.y<floor)continue
        viewBox.expandByPoint(vertex.applyMatrix4(lens.matrixWorldInverse))
      }
    }
    if(!viewBox.isEmpty()){
      const middle=viewBox.getCenter(vertex)
      const span=viewBox.getSize(size)
      const half=Math.max(span.y,span.x/1.4,.012)*.62
      lens.left=middle.x-half*1.4
      lens.right=middle.x+half*1.4
      lens.top=middle.y+half
      lens.bottom=middle.y-half
      lens.updateProjectionMatrix()
    }
    const w=560,h=400
    const target=new T.WebGLRenderTarget(w,h,{samples:4})
    target.texture.colorSpace=T.SRGBColorSpace
    const prev=this.renderer.getRenderTarget()
    const color=this.renderer.getClearColor(new T.Color()),alpha=this.renderer.getClearAlpha()
    const pixels=new Uint8Array(w*h*4)
    const clipCenter=this.boatCollision.center.value.clone()
    try{
      this.boatCollision.center.value.set(1e4,1e4)
      this.renderer.setRenderTarget(target)
      this.renderer.setClearColor(0xf5edde,1)
      this.renderer.render(studio,lens)
      this.renderer.readRenderTargetPixels(target,0,0,w,h,pixels)
    }finally{
      this.renderer.setRenderTarget(prev)
      this.renderer.setClearColor(color,alpha)
      this.boatCollision.center.value.copy(clipCenter)
      target.dispose()
      temp.forEach(geometry=>geometry.dispose())
    }
    const canvas=document.createElement('canvas')
    canvas.width=w
    canvas.height=h
    const ctx=canvas.getContext('2d')!
    const image=ctx.createImageData(w,h)
    for(let y=0;y<h;y++)image.data.set(pixels.subarray(y*w*4,(y+1)*w*4),(h-1-y)*w*4)
    ctx.putImageData(image,0,0)
    canvas.className='portrait'
    return canvas
  }

  select(item:Item) { this.onSelect(item) }

  assetBox(id:string) {
    let box=this.cachedBoxes.get(id)
    if(box)return box
    box=new T.Box3()
    for(const obj of this.rootNodes.get(id)??this.nodes.get(id)??[])box.expandByObject(obj)
    if(!box.isEmpty())this.cachedBoxes.set(id,box)
    return box
  }

  distanceTo(id:string) {
    if(!this.walking)return Infinity
    const box=this.assetBox(id)
    if(box.isEmpty())return Infinity
    const {x,y,z}=this.player
    return Math.hypot(Math.max(box.min.x-x,0,x-box.max.x), Math.max(box.min.z-z,0,z-box.max.z),
      Math.max(box.min.y-(y+1.6),0,y-box.max.y))
  }

  face(id:string) {
    const box=this.assetBox(id)
    if(box.isEmpty())return
    const p=box.getCenter(new T.Vector3())
    this.setAim([p.x,-p.z,p.y])
  }

  dropPoint(id:string):DropPoint {
    const center=this.assetBox(id).getCenter(new T.Vector3())
    const dx=center.x-this.player.x,dz=center.z-this.player.z
    const length=Math.max(.2,Math.hypot(dx,dz))
    const x=this.player.x+dx/length*.62,z=this.player.z+dz/length*.62
    const nearby=this.footing.height(x,-z,this.player.y)
    return nearby===null ? [this.player.x,this.player.y+.13,this.player.z] : [x,nearby+.13,z]
  }

  planted(kind:Species,id:string) {
    const box=this.assetBox(id)
    if(box.isEmpty())return
    const center=box.getCenter(new T.Vector3())
    this.props.plant(kind,[center.x,box.max.y,center.z])
  }

  distanceToGround(point:DropPoint) {
    return this.walking?Math.hypot(this.player.x-point[0],this.player.z-point[2]):Infinity
  }

  clearInput() {
    if(this.travelling||this.approachCamera)this.cancelAnimation()
    if(this.tap){clearTimeout(this.tap.timer);this.tap=undefined}
    this.keys.clear()
    this.stickX=this.stickY=0
    this.pointer=null
  }

  steer(x:number,y:number) {
    if(!this.keys.size && !this.stickX && !this.stickY)this.inputStarted=performance.now()
    this.stickX=Math.abs(x)<.12?0:x
    this.stickY=Math.sign(y)*Math.max(0,(Math.abs(y)-.18)/.82)**1.4
    this.invalidate()
  }

  private arrive(id:string){
    const view=arrivals[id],room=this.locations.rooms[id]
    if(!view)return this.placePlayer(room?.spawn??room?.focus??this.locations.spawn,room?.focus)
    if(!this.placePlayer(view[0]))return false
    if(id==='front_center_wine_tea_room_01')this.eyeHeight=1.3
    this.setAim(view[1])
    return true
  }

  enterLandmark(id:string,anchor:T.Vector3,done:()=>void){
    const [destination,aim]=arrivals[id]
    const start=this.footing.nearest(entrances[id])
    const end=this.footing.nearest(destination)
    if(!start||!end)return false
    const path=this.footing.route(start,end,p=>Math.hypot(p[0]-end[0],p[1]-end[1],p[2]-end[2]))
    const last=path[path.length-1]
    if(!last||Math.hypot(last[0]-end[0],last[1]-end[1])>.15)return false
    this.clearInput()
    this.cancelAnimation()
    this.slide=null
    this.controls.enabled=false
    const camera=this.orbitCamera.clone()
    this.approachCamera=camera
    const initial=camera.quaternion.clone()
    camera.lookAt(anchor)
    const facing=camera.quaternion.clone()
    const zoom=Math.max(1,Math.min(3.5,camera.position.distanceTo(anchor)/16))
    let elapsed=0,previous=performance.now()
    this.animation=(time,cancelled)=>{
      if(cancelled){
        this.approachCamera=undefined
        this.controls.enabled=true
        this.invalidate()
        return false
      }
      elapsed+=T.MathUtils.clamp(time-previous,0,70)
      previous=time
      const t=T.MathUtils.smoothstep(elapsed,0,720)
      camera.quaternion.slerpQuaternions(initial,facing,t)
      camera.zoom=T.MathUtils.lerp(1,zoom,t)
      camera.updateProjectionMatrix()
      if(t<1)return true

      // Dissolve the last full-resolution exterior frame into the doorway
      // instead of interpolating a camera through the roof.
      queueMicrotask(()=>{
        if(this.approachCamera!==camera)return
        const surface=this.renderer.domElement
        const overlay=document.createElement('canvas')
        overlay.width=surface.width
        overlay.height=surface.height
        overlay.style.cssText='position:absolute;inset:0;pointer-events:none'
        overlay.getContext('2d')?.drawImage(surface,0,0)
        this.stage.append(overlay)
        this.approachCamera=undefined
        this.onTravel()
        this.placePlayer(start,path[1]??aim)
        this.updateRoom()
        const dx=aim[0]-last[0],dy=aim[1]-last[1]
        const angle=Math.atan2(dx,dy)-this.yaw
        const eye=id==='front_center_wine_tea_room_01'?1.3:EYE_HEIGHT
        const pitch=Math.atan2(aim[2]-last[2]-eye,Math.hypot(dx,dy))
        this.followPath(path,Math.atan2(Math.sin(angle),Math.cos(angle)),eye,false,{pitch,done})
        overlay.animate([{opacity:1},{opacity:0}],{duration:430,easing:'ease-in-out'})
          .finished.finally(()=>overlay.remove())
      })
      return false
    }
    this.invalidate()
    return true
  }

  setMode(walk:boolean) {
    const modeChanged=walk!==this.walking
    this.clearInput()
    this.cancelAnimation()
    this.stopBoat()
    this.walking=walk
    this.observatory.setOverview(!walk)
    this.syncDeck()
    this.controls.enabled=!walk
    if(walk){
      if(modeChanged)this.arrive(this.currentRoom)
    } else {
      this.slide={position:startView.clone(),target:startTarget.clone()}
    }
    this.stage.focus({preventScroll:true})
    this.invalidate()
  }

  visit(id:string) {
    this.clearInput()
    this.cancelAnimation()
    this.stopBoat()
    const room=this.locations.rooms[id]
    if(!room){
      this.setRoom('')
      this.setMode(false)
      return
    }
    if(this.walking){
      if(this.arrive(id))this.setRoom(id)
      this.stage.focus({preventScroll:true})
      return
    }
    this.setRoom(id)
    const target=point(room.focus).add(new T.Vector3(0,1.25,0))
    this.slide={target,position:target.clone().add(new T.Vector3(4.6,3,5.7))}
    this.invalidate()
  }

  reset() {
    this.swingGate(0)
    this.cancelAnimation()
    this.stopBoat()
    this.setRoom('')
    this.observatory.reset()
    this.setNight(false)
    this.setMode(false)
    this.player.copy(point(this.locations.spawn))
    this.props.reset()
  }

  private setRoom(id:string) {
    if(this.currentRoom===id)return
    this.currentRoom=id
    this.syncDeck()
    this.onRoom(id)
  }

  private placePlayer(focus:Vec, target?:Vec) {
    this.setFraming(0)
    this.zoom(1)
    const floor=this.footing.nearest(focus)
    if(!floor)return false
    this.slide=null
    this.player.copy(point(floor))
    this.eyeHeight=EYE_HEIGHT
    this.yaw=this.pitch=0
    if(target && Math.hypot(target[0]-floor[0],target[1]-floor[1])>.30) {
      this.yaw=Math.atan2(target[0]-floor[0],target[1]-floor[1])
    }
    this.syncEye()
    this.invalidate()
    return true
  }

  private syncEye() {
    this.walkCamera.position.copy(this.player)
    this.walkCamera.position.y+=this.eyeHeight
    this.look.set(Math.sin(this.yaw)*Math.cos(this.pitch),Math.sin(this.pitch),-Math.cos(this.yaw)*Math.cos(this.pitch))
    this.walkCamera.lookAt(this.look.add(this.walkCamera.position))
  }

  setAim(target:Vec) {
    if(!this.walking)return
    this.setFraming(0)
    this.syncEye()
    const delta=point(target).sub(this.walkCamera.position)
    this.yaw=Math.atan2(delta.x,-delta.z)
    this.pitch=T.MathUtils.clamp(Math.atan2(delta.y,Math.hypot(delta.x,delta.z)),-MAX_PITCH,MAX_PITCH)
    this.syncEye()
    this.invalidate()
  }

  setNight(night:boolean) {
    this.night=night
    if(this.observatory.group.visible){this.observatory.set(night?'夜晚':'白昼','晴');this.invalidate();return}
    ;(this.scene.background as T.Color).set(night ? 0x344457 : 0xf2e7d3)
    this.sky.color.set(night ? 0xaac5f3 : 0xf9f4e8)
    this.sky.intensity=night ? .58 : 1.42
    this.sun.color.set(night ? 0xb4c8f0 : 0xffedcf)
    this.sun.intensity=night ? .47 : 1.76

    this.updateAccents()
    this.invalidate()
  }

  private syncDeck(){
    const active=this.walking && this.currentRoom===deck
    if(active===this.observatory.active)return
    this.observatory.enable(active,this.night)

    this.invalidate()
  }

  deckView(){
    if(this.currentRoom===deck&&this.walking)this.placePlayer([-6,14.45,1.961],[-6,30,1.961])
  }

  inRearGarden(){
    return this.player.z < -3.6 && this.player.x > -8.4 && this.player.x < 13.5
  }

  private canSail(x:number,z:number){
    return this.boatCollision.clear(x,z,(px,pz)=>this.footing.water(px,-pz))
  }

  private sailTo(target:T.Vector3,lotus:boolean){
    this.clearInput()
    const start=new T.Vector2(this.player.x,this.player.z)
    const goal=new T.Vector2(target.x,target.z)
    const route=this.boatCollision.route(start,goal,lotus,(x,z)=>this.canSail(x,z))
    if(!route.length)return this.onSailBlocked()
    const last=route[route.length-1]
    const angle=Math.atan2(goal.x-last.x,last.y-goal.y)-this.yaw
    const turn=lotus?Math.atan2(Math.sin(angle),Math.cos(angle)):0
    const path=route.map<Vec>(p=>[p.x,-p.y,this.player.y])
    this.followPath(path,turn,this.eyeHeight,false,{pitch:lotus?0:this.pitch,framing:lotus ? .22 : this.framing})
  }

  board() {
    const boat=this.nodes.get('boat_01')?.[0]
    if(!boat || this.sailing)return
    this.cancelAnimation()
    this.setFraming(0)
    this.clearInput()
    this.slide=null
    this.boatReturn=this.walking?[this.player.x,-this.player.z,this.player.y]:this.locations.spawn
    this.walking=true
    this.sailing=true
    this.observatory.setOverview(false)
    this.controls.enabled=false
    this.boatStart.clear()
    if(this.mooringLine)this.mooringLine.visible=false
    for(const node of this.rootNodes.get('boat_01')??[]){
      if(node.parent?.userData.root_asset_id!=='boat_01')this.boatStart.set(node,node.position.clone())
    }
    this.player.copy(boat.getWorldPosition(new T.Vector3()))
    this.player.y=.13
    const boatOrigin=this.player.clone()
    const berth=this.boatCollision.nearest(this.player.x,this.player.z,(x,z)=>this.canSail(x,z))
    this.translateBoat(berth.x-this.player.x,berth.y-this.player.z)
    this.player.x=berth.x
    this.player.z=berth.y
    this.boatCollision.center.value.set(this.player.x,this.player.z)
    this.berth.copy(this.player)
    this.berthOffset.set(berth.x-boatOrigin.x,berth.y-boatOrigin.z)
    this.yaw=0
    this.pitch=-.10
    this.eyeHeight=1.23
    this.setRoom('')
    this.syncEye()
    this.invalidate()
  }

  private readonly berth=new T.Vector3()
  private readonly berthOffset=new T.Vector2()
  nearDock(){
    if(!this.sailing)return false
    const [x,y]=this.locations.rooms.central_waterside_pavilion_01.focus
    return Math.hypot(this.player.x-x,this.player.z+y)<4.6 || this.player.distanceTo(this.berth)<2
  }

  get rocking(){return this.sailing && !!this.animation && !this.travelling}
  rockBoat(reset:boolean){
    this.cancelAnimation()
    this.clearInput()
    const start=performance.now()
    const parts=[...this.boatStart.keys()].map(node=>({node,angle:node.rotation.z}))
    this.animation=(time,cancelled)=>{
      const t=Math.min(1,Math.max(0,(time-start)/840))
      const roll=Math.sin(5*Math.PI*t)*(1-t)*.15
      for(const {node,angle} of parts)node.rotation.z=angle+roll
      if(t===1 && reset && !cancelled){
        for(const [node,pos] of this.boatStart)node.position.copy(pos)
        this.translateBoat(this.berthOffset.x,this.berthOffset.y)
        this.player.copy(this.berth)
        this.boatCollision.center.value.set(this.player.x,this.player.z)
        this.yaw=0
        this.pitch=-.10
      }
      this.syncEye()
      this.walkCamera.rotateZ(-roll)
      if(t===1 && !cancelled)queueMicrotask(()=>this.onPosition())
      return t<1
    }
    this.invalidate()
  }

  stopBoat() {
    if(!this.sailing)return
    this.cancelAnimation()
    this.sailing=false
    this.setFraming(0)
    for(const [node,start] of this.boatStart){
      node.position.copy(start)
      node.updateWorldMatrix(true,true)
    }
    this.boatStart.clear()
    const docked=this.nodes.get('boat_01')?.[0]?.getWorldPosition(new T.Vector3())
    if(this.mooringLine)this.mooringLine.visible=true
    if(docked)this.boatCollision.center.value.set(docked.x,docked.z)
    if(this.boatReturn)this.placePlayer(this.boatReturn)
    this.boatReturn=null
    this.updateRoom()
    this.invalidate()
  }

  canCollect(id:string) {
    const node=this.nodes.get(id)?.[0]
    if(!node || !this.sailing)return false
    const p=node.getWorldPosition(new T.Vector3())
    return Math.hypot(p.x-this.player.x,p.z-this.player.z)<lotusReach
  }

  private cancelAnimation() {
    const run=this.animation
    this.animation=null
    run?.(Number.POSITIVE_INFINITY,true)
  }

  shake(id:string) {
    this.cancelAnimation()
    const nodes=(this.rootNodes.get(id)??[]).filter(node=>node.parent?.userData.root_asset_id!==id)
    const initial=nodes.map(node=>node.position.y)
    const start=performance.now()
    this.animation=time=>{
      const t=Math.min(1,(time-start)/610)
      const offset=Math.sin(t*25)*.028*(1-t)
      nodes.forEach((node,index)=>{
        node.position.y=initial[index]+offset
        node.updateWorldMatrix(true,true)
      })
      for(const batch of this.treeDraws.get(id)??[])batch.position.y=offset
      return t<1
    }
    this.invalidate()
  }

  swing() {
    this.cancelAnimation()
    const parts=this.rootNodes.get('swing_01')??[]
    const seat=parts.find(n=>n.userData.asset_id==='swing_01')
    if(!seat)return Promise.resolve(false)
    const bounds=new T.Box3().setFromObject(seat)
    const center=bounds.getCenter(new T.Vector3())
    this.placePlayer([center.x,-center.z,bounds.min.y])
    this.updateRoom()
    this.onPosition()
    const ropes=parts.filter(o=>o.name.includes('hemp_ropes'))
    const stored=ropes.map(node=>node.rotation.x)
    const initialPitch=this.pitch
    const start=performance.now()
    this.eyeHeight=1.14
    return new Promise<boolean>(resolve=>{
      this.animation=(time,cancelled)=>{
        const t=Math.min(1,(time-start)/2500)
        const sway=Math.sin(t*Math.PI*4)*Math.sin(t*Math.PI)
        ropes.forEach((node,i)=>{node.rotation.x=stored[i]+.07*sway})
        this.pitch=initialPitch+.12*sway
        if(t===1){
          this.eyeHeight=EYE_HEIGHT
          resolve(!cancelled)
        }
        this.syncEye()
        return t<1
      }
      this.invalidate()
    })
  }

  private translateBoat(dx:number,dz:number){
    for(const node of this.boatStart.keys()){
      node.position.x+=dx
      node.position.z+=dz
      node.updateWorldMatrix(true,true)
    }
  }

  private tryStep(dx:number,dz:number) {
    const x=this.player.x+dx,z=this.player.z+dz
    if(this.sailing){
      if(!this.canSail(x,z))return false
      this.translateBoat(dx,dz)
      this.boatCollision.center.value.set(x,z)
    }else{
      const height=this.footing.height(x,-z,this.player.y)
      if(height===null)return false
      this.player.y=height
    }
    this.player.x=x
    this.player.z=z
    return true
  }

  private move(dt:number) {
    if(this.travelling && (this.keys.size||this.stickX||this.stickY))this.cancelAnimation()
    if(!this.walking || this.graphicsLost || document.querySelector('dialog[open]') || this.animation && this.eyeHeight<EYE_HEIGHT)return false
    const held=(a:string,b:string)=>Number(this.keys.has(a)||this.keys.has(b))
    const forward=T.MathUtils.clamp(held('w','arrowup')-held('s','arrowdown')+this.stickY,-1,1)
    const side=held('d','arrowright')-held('a','arrowleft')
    const turn=-this.stickX*1.36*dt
    if(turn)this.yaw-=turn
    const divisor=Math.max(1,Math.hypot(forward,side))
    const distance=dt*(this.sailing?2.25:WALK_SPEED)/divisor
    const dx=(Math.sin(this.yaw)*forward+Math.cos(this.yaw)*side)*distance
    const dz=(-Math.cos(this.yaw)*forward+Math.sin(this.yaw)*side)*distance
    if(Math.abs(dx)+Math.abs(dz)===0){
      if(turn)this.syncEye()
      return Boolean(turn)
    }

    const steps=Math.ceil(Math.hypot(dx,dz)/.041)
    const sx=dx/steps,sz=dz/steps
    let moved=false
    for(let step=0;step<steps;step++){
      // Guide longitudinal strokes through the narrow gap. Every assist is
      // swept in the same short, hull-checked increments as manual movement.
      if(this.sailing && Math.abs(sz)>Math.abs(sx) && this.player.x<-20.25 &&
          (sz<0 ? this.player.z<1.8 && this.player.z>-6 : this.player.z>-8 && this.player.z<.3)){
        const bias=T.MathUtils.clamp(-21.56-this.player.x,-Math.abs(sz),Math.abs(sz))
        if(this.tryStep(bias,sz) || (bias && this.tryStep(bias,0))){moved=true;continue}
      }
      if(this.tryStep(sx,sz)){moved=true;continue}
      if(sx && this.tryStep(sx,0))moved=true
      if(sz && this.tryStep(0,sz))moved=true
    }
    if(moved || turn){
      if(!this.sailing){
        this.zoom(T.MathUtils.damp(this.walkCamera.zoom,1,12,dt))
        this.eyeHeight=T.MathUtils.damp(this.eyeHeight,EYE_HEIGHT,9,dt)
        if(this.framing)this.setFraming(this.framing<.001?0:T.MathUtils.damp(this.framing,0,9,dt))
      }
      this.syncEye()
      this.updateRoom()
      this.onPosition()
    }
    return moved || Boolean(turn)
  }

  private updateRoom() {
    if(this.sailing)return
    const hit=Object.values(this.locations.rooms).find(room=>room.zones.some(([lo,hi])=>
      this.player.x>=lo[0] && this.player.x<=hi[0] && -this.player.z>=lo[1] && -this.player.z<=hi[1] && Math.abs(this.player.y-hi[2])<.41))
    this.setRoom(hit?.room_id??'')
  }

  private updateAccents() {
    // Keep the material shader limited to three nearby point lights.
    const origin=this.camera.position
    const nearest=this.accentSources.slice().sort((a,b)=>a.position.distanceToSquared(origin)-b.position.distanceToSquared(origin))
    this.accents.forEach((light,i)=>{
      const source=nearest[i]
      if(!source){light.intensity=0;return}
      light.position.copy(source.position)
      light.color.copy(source.color)
      light.intensity=source.intensity*(this.night?1.65:1)
    })
  }

  private draw() {
    if(this.graphicsLost)return
    const start=performance.now()
    try {
      this.renderer.render(this.scene,this.camera)
      if(!this.walking&&!this.approachCamera)this.onOverview()
    } catch(error) {
      this.graphicsLost=true
      this.onGraphics(error instanceof Error ? '图形绘制中止。'+error.message : '图形绘制中止。')
    }
    this.frameCost=this.frameCost*.82+(performance.now()-start)*.18
    this.needsRender=false
  }

  private frame=(time:number)=>{
    this.frameRequest=0
    const dt=this.lastTime?Math.min(.18,(time-this.lastTime)/1000):1/60
    this.lastTime=time
    if(this.graphicsLost || document.hidden){this.lastTime=0;return}
    const inputTime=Math.min(.038,dt,Math.max(0,(time-this.inputStarted)/1000))
    if(inputTime && this.move(inputTime))this.needsRender=true
    if(!this.walking){
      if(this.slide){
        const alpha=1-Math.exp(-dt*9)
        this.orbitCamera.position.lerp(this.slide.position,alpha)
        this.controls.target.lerp(this.slide.target,alpha)
        if(this.orbitCamera.position.distanceToSquared(this.slide.position)+this.controls.target.distanceToSquared(this.slide.target)<.000075)this.slide=null
        this.needsRender=true
      }
      if(this.controls.update(dt))this.needsRender=true
    }
    if(this.animation){
      if(!this.animation(time))this.animation=null
      this.needsRender=true
    }
    if(this.observatory.group.visible){this.observatory.tick(time);this.needsRender=true}
    if(this.props.advance(time))this.needsRender=true
    if(this.needsRender){
      this.updateAccents()
      this.draw()
    }
    if(this.observatory.group.visible || this.slide || this.animation || this.props.falling || this.keys.size || this.stickX || this.stickY || !this.walking && this.frameCost<200 && this.needsRender){
      if(!this.frameRequest)this.frameRequest=requestAnimationFrame(this.frame)
    }else if(!this.frameRequest){
      this.lastTime=0
    }
  }
}

