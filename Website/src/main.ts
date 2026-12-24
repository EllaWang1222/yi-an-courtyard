import silkUrl from './folded-silk.png?inline'
import rubbingUrl from './rubbing.jpg?inline'
import robeUrl from './robe.svg?inline'
import { tasks, targets } from './observatory'
import './style.css'
import { Garden } from './garden'
import { Vector3 } from 'three'
import { Progress, readData } from './data'
import { loadLocalPayload } from './payload'
import { flowerSpecies } from './flower-props'
import type { DropPoint, Species } from './flower-props'
import type { Game, Item, Locations, Manifest, Vec, Verse } from './data'

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const panel = el<HTMLDialogElement>('panel')
const body = el('panel-body')
const stage = el('stage')
const selector = el<HTMLSelectElement>('room')
const progress = new Progress()
const frame = el('viewfinder')
const hint = el('hint')
let messageTimer = 0
let walking = false
let night = false
let currentRoom = ''
let boatActive = false
let dialogGroup = ''

function paragraph(text: string, className = '') {
  const p = document.createElement('p')
  p.textContent = text
  if (className) p.className = className
  return p
}
function button(text: string, event: () => void, className = '') {
  const element = document.createElement('button')
  element.type = 'button'
  element.textContent = text
  element.className = className
  element.addEventListener('click',event)
  return element
}
function message(text: string) {
  const box = el('toast')
  ;(panel.open?panel:el('experience')).append(box)
  box.textContent = text
  box.hidden = false
  clearTimeout(messageTimer)
  messageTimer = window.setTimeout(()=>box.hidden=true,3900)
}
function open(title: string) {
  el('panel-title').textContent = title
  body.replaceChildren()
  panel.scrollTop=0
  el('toast').hidden=true
  el('restart-dialog').hidden=!dialogGroup
  if (!panel.open) panel.showModal()
}
function dismiss() {
  if (panel.open) panel.close()
  stage.focus({preventScroll:true})
}
el('close').addEventListener('click',dismiss)

const enter=el<HTMLButtonElement>('enter')
const cover=el('cover')
const loading=el('loading')
const meter=loading.querySelector('progress')??document.createElement('progress')
meter.max=1
meter.setAttribute('aria-label','高清庭院读取进度')
loading.prepend(meter)
loading.hidden=true
loading.setAttribute('role','status')
let ratio=0
function showProgress(value:number){
  ratio=Math.min(1,value)
  if(!cover.classList.contains('requested'))return
  loading.hidden=false
  meter.value=ratio
  meter.hidden=ratio===1
  enter.textContent=ratio===1?'庭院将启':'正在入园'
  el('load-copy').textContent=ratio===1?'正在准备亭台花木…':'正在读取高清庭院 · '+Math.floor(ratio*100)+'%'
}
enter.disabled=false
const entryRequested=new Promise<void>(resolve=>{
  enter.addEventListener('click',()=>{
    cover.classList.add('requested')
    enter.disabled=true
    showProgress(ratio)
    resolve()
  },{once:true})
})

async function start() {
  await loadLocalPayload()
  const [manifest,poetry,locations] = await Promise.all([
    readData<Manifest>('interaction_manifest'),
    readData<{verses:Verse[]}>('poetry'),
    readData<Locations>('rooms'),
  ])
  const garden = new Garden(stage,locations,manifest.items)
  const experience=el('experience')
  const enterYard=button('入庭',async()=>{
    enterYard.hidden=true
    signs.hidden=true
    stage.inert=true
    await garden.approachGate()
    walking=true
    updateMode()
    gateButton.hidden=false
    gateButton.focus()
  })
  enterYard.id='enter-yard'
  const gateButton=button('点击大门，推门入庭',async()=>{
    gateButton.hidden=true
    await garden.openGate()
    experience.classList.remove('arrival')
    stage.inert=false
    signs.inert=false
    dialogGroup=''
    open('欢迎来到易安庭院。')
    body.append(
      paragraph('亭台楼阁错落其间，花木器物各有其意，亦藏着词人的生活痕迹与文学记忆。'),
      paragraph('庭院之中，散落着李清照《漱玉词》中的词作。请漫步园中，探访各处景致，寻觅隐藏的文物与意象，收集散落的词作，逐步补全《漱玉词》，在景物与文字之间，走近李清照的文学世界。'),
      paragraph('且随步而行，开启这场寻词访园之旅。'),
      button('开始游览',dismiss)
    )
    panel.addEventListener('close',renderCounters,{once:true})
  })
  gateButton.id='open-gate'
  experience.addEventListener('click',e=>{
    if(!gateButton.hidden && garden.hitsGate(e.clientX,e.clientY))gateButton.click()
  })
  const flowers=document.createElement('aside')
  flowers.id='flower-progress'
  flowers.setAttribute('aria-live','polite')
  flowers.hidden=enterYard.hidden=gateButton.hidden=true
  experience.append(enterYard,gateButton,flowers)
  function beginVisit(){
    experience.classList.add('arrival')
    stage.inert=false
    signs.inert=true
    enterYard.hidden=false
    setWalk(false)
    garden.previewYard()
  }
  const guide=el('target-guide')
  let guideFrame=0
  let resumeDeck=false
  let observing=false
  let run=0
  let offering=''
  let winePicking=false
  let boudoirActive=false
  const postponed=new Set<string>()
  const joystick=el('joystick')
  const thumb=el('joystick-thumb')
  let activePointer:number|null=null
  const releaseStick=()=>{
    activePointer=null
    thumb.style.translate=''
    garden.steer(0,0)
  }
  const moveStick=(event:PointerEvent)=>{
    if(event.pointerId!==activePointer)return
    const bounds=joystick.getBoundingClientRect()
    const radius=bounds.width*.31
    const dx=(event.clientX-bounds.left-bounds.width/2)/radius
    const dy=(event.clientY-bounds.top-bounds.height/2)/radius
    const length=Math.max(1,Math.hypot(dx,dy))
    thumb.style.translate=`${dx/length*radius}px ${dy/length*radius}px`
    garden.steer(dx/length,-dy/length)
  }
  joystick.addEventListener('pointerdown',event=>{
    if(event.button!==0 || activePointer!==null)return
    event.preventDefault()
    activePointer=event.pointerId
    joystick.setPointerCapture(event.pointerId)
    moveStick(event)
  })
  joystick.addEventListener('pointermove',moveStick)
  for(const name of ['pointerup','pointercancel','lostpointercapture'] as const){
    joystick.addEventListener(name,event=>{if(event.pointerId===activePointer)releaseStick()})
  }
  window.addEventListener('blur',releaseStick)
  panel.addEventListener('toggle',()=>{
    if(panel.open){releaseStick();garden.clearInput()}
    refreshNearby()
  })
  garden.onGraphics=text=>{
    const overlay=el('graphics')
    el('graphics-message').textContent=text
    overlay.hidden=!text
    if(text)releaseStick()
  }
  const verses = new Map(poetry.verses.map(v=>[v.verse_id,v]))
  const source = new Map(poetry.verses.map(v=>[v.source_row_id,v]))
  const games = new Map(manifest.games.map(g=>[g.game_id,g]))
  const deckGame=games.get('landscape_observation_game')!
  deckGame.unlock_verse_ids=[...new Set([...deckGame.unlock_verse_ids,...tasks.flatMap(t=>t.rows.map(n=>source.get(n)!.verse_id))])]
  const legacyGroups=new Map<string,Set<string>>()
  for(const game of manifest.games){
    const completed=progress.done(game)
    const started=progress.hasStage(game.interaction_group_id)
    const related=manifest.items.filter(i=>i.game_id===game.game_id).flatMap(i=>i.verse_ids)
    if(completed || started)legacyGroups.set(game.interaction_group_id,new Set(completed?[...related,...game.unlock_verse_ids]:[...related,...game.unlock_verse_ids].filter(id=>!manifest.games.some(other=>other!==game&&progress.done(other)&&other.unlock_verse_ids.includes(id)))))
  }
  progress.trackLegacy(legacyGroups)
  // Old two-question saves keep their earned verses. New scenery remains playable.
  if(progress.done(deckGame)){
    const prior=progress.stage<{index?:number;observed?:string[]}>(deckGame.interaction_group_id,{})
    if(prior.index===2&&!prior.observed)progress.expandGame(deckGame)
  }
  const redVerse=source.get(47)!.verse_id
  progress.requireVerse(redVerse,'lotus_boat_game','荷花'+redVerse)
  // Reconcile each completed scene separately, preserving replay ownership and hints.
  for(const game of manifest.games){
    if(progress.done(game))progress.unlock(game.unlock_verse_ids,game.interaction_group_id)
  }
  const lookup = new Map(manifest.items.map(item=>[item.asset_id,item]))
  const bed=lookup.get('canopy_bed_01')!
  bed.verse_ids=[...new Set([...bed.verse_ids,...lookup.get('quilt_01')!.verse_ids])]
  const swingButton = button('坐上秋千',()=>{ const s=lookup.get('swing_01'); if(s) garden.select(s) })

  for (const room of Object.values(locations.rooms)) selector.add(new Option(room.display_name_zh,room.room_id))
  selector.addEventListener('change',()=>goToRoom(selector.value))
  function goToRoom(room:string){
    resumeDeck=false
    if(room && !walking)setWalk(true)
    visitRoom(room)
    offerRoomGame(room)
  }
  function offerRoomGame(room:string){
    const game=manifest.games.find(g=>g.room_id===room) ?? (room==='corridor_01'?games.get('flower_collection'):undefined)
    if(game && !progress.done(game))promptGame(game)
  }
  garden.onSailBlocked=()=>message('此处无法靠近，请双击开阔水面或荷莲。')
  garden.onTravel=()=>{
    resumeDeck=false
    if(!walking)setWalk(true)
    hideOffer()
    releaseStick()
  }
  const signs=document.createElement('div')
  signs.className='room-signs'
  stage.after(signs)
  const landmarks=Object.values(locations.rooms).map(room=>{
    const [x,y,z]=room.focus
    const height=room.room_id==='waterside_bridge_01'?1:4.2
    const anchor=new Vector3(x,z+height,-y)
    const sign=button(room.display_name_zh,()=>{
      if(garden.enterLandmark(room.room_id,anchor,()=>offerRoomGame(room.room_id))){
        signs.hidden=true
        stage.focus({preventScroll:true})
      }else message('暂时无法找到入口，请从庭院导览进入。')
    },'room-sign')
    signs.append(sign)
    return {sign,anchor}
  })
  garden.onOverview=()=>{
    signs.hidden=false
    const reserved=enterYard.hidden?[]:[el('experience').querySelector('.brand')!,enterYard].map(e=>e.getBoundingClientRect())
    const occupied:{x:number;y:number;half:number}[]=[]
    for(const {sign,anchor} of landmarks){
      const p=anchor.clone().project(garden.orbitCamera)
      const x=(1+p.x)*innerWidth/2,top=(1-p.y)*innerHeight/2
      const half=14+(sign.textContent?.length??0)*8
      const y=[top,top+36,top-36,top+72,top-72].find(candidate=>candidate>=22&&candidate<innerHeight-24&&
        !reserved.some(r=>x+half>r.left&&x-half<r.right&&candidate+20>r.top&&candidate-20<r.bottom)&&
        !occupied.some(b=>Math.abs(x-b.x)<half+b.half&&Math.abs(candidate-b.y)<36))
      sign.hidden=Math.abs(p.z)>1||Math.abs(p.y)>1||x<half||x>innerWidth-half||y===undefined
      if(sign.hidden||y===undefined)continue
      occupied.push({x,y,half})
      sign.style.left=x+'px'
      sign.style.top=y+'px'
    }
  }
  const toggle=el('guide-toggle')
  toggle.addEventListener('click',()=>{
    const content=el('guide-body')
    content.hidden=!content.hidden
    toggle.textContent=content.hidden?'⌄':'⌃'
    toggle.setAttribute('aria-expanded',String(!content.hidden))
    toggle.setAttribute('aria-label',content.hidden?'展开庭院导览':'收起庭院导览')
  })
  el('poetry-progress').addEventListener('click',showCollection)
  el('orbit').addEventListener('click',()=>setWalk(false))
  el('walk').addEventListener('click',()=>setWalk(true))
  el('time').addEventListener('click',()=>setTime(env.group.visible?env.time!=='夜晚':!night))
  function setTime(value:boolean) {
    night=value
    garden.setNight(night)
    instruction()
    el('time').textContent = night ? '天明' : '入夜'
    el('time').setAttribute('aria-pressed',String(night))
  }
  el('restart').addEventListener('click',()=>{
    run++
    resumeDeck=false
    progress.reset()
    winePicking=boudoirActive=false
    postponed.clear()
    dismiss()
    stopObservation()
    releaseStick()
    walking=boatActive=false
    currentRoom=''
    selector.value=''
    setTime(false)
    garden.reset()
    beginVisit()
    renderGuide()
    el('toast').hidden=true
  })
  el('restart-dialog').addEventListener('click',()=>{
    const game=games.get(dialogGroup)
    dialogGroup=''
    run++
    dismiss()
    if(!game)return
    progress.restart(game.interaction_group_id)
    progress.restart('finale')
    if(game===deckGame){stopObservation();progress.restart('skyHints')}
    if(game.game_id==='boudoir_search_game'){
      progress.restart('room_hints')
      boudoirActive=false
    }
    if(game.game_id==='lotus_boat_game')progress.restart('sailed')
    if(game.game_id==='flower_collection'){
      garden.props.reset()
      progress.restart('flower_started')
    }
    winePicking=false
    postponed.delete(game.game_id)
    enterGame(game)
    renderGuide()
    message('已重新开始'+game.title)
  })
  function stopObservation() {
    if(observing){
      clearTimeout(messageTimer)
      el('toast').hidden=true
    }
    observing=false
    frame.hidden=true
    guide.hidden=true
    cancelAnimationFrame(guideFrame)
    deckTools()
  }
  function visitRoom(id:string) {
    stopObservation()
    hideOffer()
    releaseStick()
    boatActive=false
    winePicking=false
    resumeDeck=false
    garden.visit(id)
    walking=garden.isWalking
    updateMode()
    refreshNearby()
  }

  function setWalk(value: boolean) {
    if(!value&&observing)resumeDeck=true
    stopObservation()
    hideOffer()
    releaseStick()
    walking = value
    boatActive = false
    winePicking=false
    garden.setMode(value)
    if(value&&resumeDeck&&env.active){resumeDeck=false;garden.deckView();observe(deckGame)}
    updateMode()
    refreshNearby()
  }
  function updateMode() {
    el('experience').classList.toggle('sailing',boatActive)
    signs.hidden=walking
    el('walk').setAttribute('aria-pressed',String(walking))
    el('orbit').setAttribute('aria-pressed',String(!walking))
    joystick.hidden=!walking
    deckTools()
    if(observing)return
    hint.textContent = boatActive ? 'WASD 或摇杆驾舟 · 点击近处荷莲采集' :
      walking ? 'WASD 或摇杆行走 · 拖动转向' : '拖动旋转 · 滚轮缩放 · 点击物品'
    const tip=document.createElement('small')
    tip.textContent=boatActive?'双击水面或荷莲，自动驶近':'双击场景或物品，自动走到附近'
    hint.append(tip)
  }
  function renderGuide() {
    renderCounters()
    const tasks = el('tasks')
    tasks.replaceChildren()
    for (const game of manifest.games) {
      const row = document.createElement('div')
      row.className = 'task'
      const status = progress.done(game) ? '已完成' : '待完成'
      const statusText = document.createElement('span')
      statusText.textContent = status
      const entry = button(game.title,()=>enterGame(game))
      row.append(entry,statusText)
      tasks.append(row)
    }
    const roomItems = manifest.items.filter(item => item.room_id===currentRoom && (item.interaction_type==='poem_card'||item.interaction_type==='action_interaction'))
    const seen = new Set<string>()
    if (roomItems.length) {
      const cards = document.createElement('div')
      cards.className = 'cards'
      for (const item of roomItems) {
        if (item.interaction_group_id==='stone_seals_poem_card'||seen.has(item.interaction_group_id)) continue
        cards.append(button(item.display_name_zh,()=>garden.select(item)))
        seen.add(item.interaction_group_id)
      }
      tasks.append(cards)
    }
    tasks.append(swingButton)
  }

  function displayVerses(title: string, ids: string[]) {
    open(title)
    el('restart-dialog').hidden=!dialogGroup
    const list = [...new Set(ids)].map(id=>verses.get(id)).filter((v):v is Verse=>Boolean(v))
    body.append(paragraph(list.length ? `已解锁 ${list.filter(v=>progress.unlocked(v.verse_id)).length} / ${list.length}` : '当前语料中暂无此类藏品的直接关联词句。','muted'))
    for (const verse of list) {
      const card = document.createElement('article')
      card.className = 'verse'
      const unlocked = progress.unlocked(verse.verse_id)
      card.append(paragraph(unlocked ? verse.original_text : '待解锁'),
        paragraph(`《${verse.poem_title}》 · ${verse.collection} · ${unlocked ? '已解锁' : '待解锁'}`,'muted'),
        paragraph((dialogGroup===deckGame.game_id?verse.imagery.join(' · ')+' · ':'')+verse.imagery_terms.join(' · '),'tags'))
      body.append(card)
    }
  }
  function correct(next:()=>void){
    const label=paragraph('回答正确','reward correct')
    body.prepend(label)
    panel.scrollTop=0
    body.querySelectorAll('button').forEach(b=>b.disabled=true)
    const session=run
    window.setTimeout(()=>{
      if(session===run && label.isConnected && panel.open)next()
    },2000)
  }

  function portrait(item:Item,part?:string){
    const reference=item.asset_id==='stele_rubbing_01'?rubbingUrl:item.asset_id.startsWith('folded_silk_')?silkUrl:null
    if(reference){
      const image=new Image()
      image.className='portrait costume'
      image.src=reference
      image.alt=item.display_name_zh
      body.prepend(image)
      return
    }
    if(item.asset_id.startsWith('hanging_robe_')){
      const robe=new Image()
      robe.className='portrait costume'
      robe.src=robeUrl
      robe.alt='浅杏色对襟旋袄与豆绿色百迭裙'
      body.prepend(robe)
      return
    }
    const image=garden.portrait(item.asset_id,part)
    if(image){
      image.setAttribute('aria-label',item.display_name_zh)
      body.prepend(image)
      if(item.action==='answer_wine')image.after(paragraph('酒是李清照灵感的催化剂','wine-note'))
    }
  }

  function itemCard(item:Item,owned:boolean,title=item.display_name_zh,ids=item.verse_ids,part?:string){
    dialogGroup=item.game_id??''
    if(item.action==='answer_tea')title='茶杯'
    if(item.action==='answer_wine')title='酒杯'
    if(owned){
      progress.unlock(ids,games.get(dialogGroup)?.interaction_group_id)
      renderCounters()
      displayVerses(title,ids)
    }else{
      open(title)
      body.append(paragraph('完成对应线索后，可在这里重读相关词句。','muted'))
    }
    portrait(item,part)
    if(item.display_name_zh==='梳妆镜匣'){
      body.querySelector('.portrait')?.after(paragraph('盛放梳妆用品的匣子。“宝奁”一词更添几分珍视与爱惜的情感色彩。','muted'))
    }
  }

  function finish(game: Game) {
    dialogGroup=game.game_id
    const earned=!progress.done(game)&&(game!==deckGame||!progress.stage<{rewarded?:boolean}>(game.interaction_group_id,{}).rewarded)
    progress.finish(game)
    renderGuide()
    displayVerses(game.title+' · 场景词集',game.unlock_verse_ids)
    if(earned)body.prepend(paragraph('完成任务，获得 1 次提示','reward'))
  }
  garden.onRoom = room => {
    experience.classList.toggle('at-table',room==='front_center_wine_tea_room_01')
    currentRoom = room
    selector.value = room
    if (room!=='observation_deck_01') {
      stopObservation()
      updateMode()
    }
    renderGuide()
    if(room==='rear_right_music_collection_room_01' && walking)
      message('琴声有韵，金石有情。点击屋内的乐器与藏品，寻觅散落的词句。')
    if (room==='observation_deck_01' && walking) {
      const game = games.get('landscape_observation_game')!
      if (!progress.done(game)) message('已到观景台。打开「望月寻景」开始观察。')
    }
  }
  garden.onSelect = (item,material,height,partId) => {
    if(item.interaction_group_id==='stone_seals_poem_card')return
    if(/^quilt_|^mattress_|^pillow_/.test(item.asset_id))item=lookup.get('canopy_bed_01')!
    if(item.asset_id.startsWith('bronze_ding_') || item.asset_id==='stele_rubbing_01'){
      dialogGroup=''
      const bonus=progress.stage('jinshi',{read:false})
      open(item.display_name_zh)
      if(item.asset_id==='stele_rubbing_01'){
        panel.addEventListener('close',()=>{
          if(!panel.open&&currentRoom===item.room_id)garden.viewRubbing()
        },{once:true})
      }
      portrait(item)
      body.append(paragraph((bonus.read?'彩蛋 · ':'解锁彩蛋 · ')+'《金石录后序》','reward'),
        paragraph('李清照与赵明诚皆酷爱金石书画，婚后常共同搜访古籍、碑刻、书画与青铜彝器，并一同校勘题签、鉴赏考订。赵明诚编纂《金石录》，系统整理历代金石碑铭，二人也因此留下了一段以文物为伴、以考据为乐的雅事。'),
        paragraph('得书画彝鼎，亦摩玩舒卷，指摘疵病，夜尽一烛为率。——《金石录后序》（李清照）','quoted'))
      bonus.read=true;progress.update();return
    }
    if(item.action==='observe'&&env.active){
      if(!observing&&!progress.done(deckGame))observe(deckGame)
      return
    }
    if (item.game_id) {
      const game=games.get(item.game_id)!
      if(boatActive && !['board','collect_lotus','locate_boat'].includes(item.action))return message('请先靠近临水亭上岸')
      if(item.action==='collect_lotus')return collectLotus(game,item,material,height)
      if(item.action==='locate_boat' && boatActive)return sailingOffer()
      if(item.action==='board' && boatActive)return itemCard(item,true,'小舟',boatVerses(game))
      if(item.action==='board' && (progress.done(game)||progress.stage('sailed',{yes:false}).yes)){
        itemCard(item,true,'小舟',boatVerses(game))
        if(garden.distanceTo('boat_01')<3.3)body.prepend(button('登舟',()=>startBoat(game)))
        return
      }
      if(item.flower_species && petals().placed.includes(item.flower_species as Species))
        return flowerCard(item.flower_species as Species)
      if(progress.done(game)){
        if(item.action_after_completion || item.action==='observe' || item.action==='locate_boat')return showGame(game)
        return itemCard(item,true)
      }
      if(item.action.startsWith('answer_') && !winePicking){
        const drink=item.action==='answer_wine'?'酒':'茶'
        itemCard(item,drinkCases.slice(0,wineState(game).index).some(([,kind])=>kind===drink))
        if(garden.distanceTo('wine_table_01')<2.35)body.prepend(button('酒席寻杯',()=>drinks(game)))
        return
      }
      switch(game.game_id){
        case 'wine_tea_game':
          if(currentRoom!==game.room_id || garden.distanceTo('wine_table_01')>2.35)return message('请走近酒茶桌')
          if(winePicking && ['answer_wine','answer_tea'].includes(item.action))answerDrink(game,item)
          else if(item.asset_id==='wine_table_01' || ['answer_wine','answer_tea'].includes(item.action)){postponed.delete(game.game_id);promptGame(game)}
          return
        case 'study_poem_puzzle':
          if(item.asset_id!=='study_desk_01'){
            itemCard(item,false)
            if(garden.distanceTo('study_desk_01')<2.4)body.append(button(game.title,()=>study(game)))
            return
          }
          if(currentRoom===game.room_id && garden.distanceTo('study_desk_01')<2.4){postponed.delete(game.game_id);promptGame(game)}
          else message('请走近书斋的书案')
          return
        case 'boudoir_search_game': return matchBoudoir(game,item,partId)
        case 'lotus_boat_game':
          if(item.action==='board' && garden.distanceTo('boat_01')>3.3)return message('请走到舟亭临水一侧')

          if(!boatActive){postponed.delete(game.game_id);promptGame(game)}
          return
        default:return showGame(game,item)
      }
    } else if (item.action==='sit_and_swing') {
      stopObservation()
      releaseStick()
      dismiss()
      if (!walking) {
        walking = true
        garden.setMode(true)
        updateMode()
      }
      const session=run
      message('秋千轻摆')
      void garden.swing().then(completed=>{
        if(!completed || session!==run)return
        progress.unlock(item.verse_ids)
        renderCounters()
        itemCard(item,true)
      })
    } else {
      progress.unlock(item.verse_ids)
      renderCounters()
      itemCard(item,true)
    }
  }

  const boudoirCases = [
    {row:2,label:'床榻寝具'}, {row:73,label:'香炉香料与烟气'},

    ...poetry.verses.filter(v=>v.primary_imagery==='梳妆镜台').slice(0,2).map(v=>({row:v.source_row_id,label:'梳妆镜台'})),
  ]
  const drinkCases: [number,'酒'|'茶'][] = [[167,'酒'],[8,'茶'],[53,'酒'],[186,'茶'],[60,'茶']]
  const lotusKinds = ['荷花','荷叶','莲蓬'] as const
  function showGame(game: Game, item?: Item) {
    dialogGroup=game.game_id
    if(game.game_id!=='landscape_observation_game' || progress.done(game)){
      stopObservation()
      updateMode()
    }
    if (progress.done(game)) return displayVerses(game.title+' · 场景词集',game.unlock_verse_ids)
    switch (game.game_id) {
      case 'boudoir_search_game': return boudoir(game)
      case 'study_poem_puzzle': return study(game)
      case 'wine_tea_game': return drinks(game)
      case 'flower_collection': return flowerGame(game,item)
      case 'lotus_boat_game': return startBoat(game)
      case 'landscape_observation_game': return observe(game)
    }
  }

  const poems=[...new Set(poetry.verses.map(v=>v.poem_id))].map(id=>poetry.verses.filter(v=>v.poem_id===id))
  const finale=el<HTMLDialogElement>('finale')
  let finaleTimer=0
  function renderCounters() {
    el('hint-budget').textContent=`提示剩余：\n${progress.hints} 次`
    const collected=poems.filter(lines=>lines.every(v=>progress.unlocked(v.verse_id))).length
    el('poetry-count').textContent=`${collected} / ${poems.length}`
    const complete=collected===poems.length && manifest.games.every(game=>progress.done(game))
    if(!complete){
      clearTimeout(finaleTimer)
      finaleTimer=0
      return
    }
    if(experience.classList.contains('arrival') || !el('cover').hidden || finaleTimer || progress.hasStage('finale'))return
    // Let the last correct-answer animation finish. Keep its result card underneath.
    finaleTimer=window.setTimeout(()=>{
      finaleTimer=0
      releaseStick()
      garden.clearInput()
      finale.showModal()
      progress.stage('finale',true)
      progress.update()
    },panel.open || observing ? 2200 : 0)
  }

  function showCollection() {
    dialogGroup=''
    stopObservation()
    updateMode()
    open('漱玉词 · 收集进度')
    const all=poetry.verses.slice().sort((a,b)=>a.source_row_id-b.source_row_id)
    const tabs=document.createElement('div')
    tabs.className='collection-tabs'
    const shelf=document.createElement('div')
    body.append(paragraph('集齐一首的全部词句，才计入总进度。完成六项任务即可集齐全册。','muted'))
    body.append(tabs,shelf)
    const collections=['正集','存疑']
    const render=(collection:string)=>{
      shelf.replaceChildren()
      tabs.querySelectorAll('button').forEach((tab,index)=>tab.setAttribute('aria-pressed',String(collections[index]===collection)))
      const groups=new Map<string,Verse[]>()
      for(const verse of all.filter(v=>v.collection===collection)){
        const group=groups.get(verse.poem_id)
        if(group)group.push(verse)
        else groups.set(verse.poem_id,[verse])
      }
      let index=0
      for(const list of groups.values()){
        index++
        const book=document.createElement('details')
        book.className='poetry-book'
        const count=list.filter(v=>progress.unlocked(v.verse_id)).length
        const heading=document.createElement('summary')
        heading.textContent=`${String(index).padStart(2,'0')}　${count?'《'+list[0].poem_title+'》':'待解锁'}　${count} / ${list.length}`
        book.append(heading)
        for(const verse of list.sort((a,b)=>a.order-b.order)){
          const owned=progress.unlocked(verse.verse_id)
          const row=paragraph(owned?verse.original_text:'────────','folio-line'+(owned?'':' locked-line'))
          if(!owned)row.setAttribute('aria-label',`第 ${verse.order} 句待解锁`)
          book.append(row)
        }
        shelf.append(book)
      }
    }
    collections.forEach((name,i)=>tabs.append(button(i?'存疑集':name,()=>render(name))))
    render('正集')
  }

  function hideOffer() {
    offering=''
    el('approach').hidden=true
  }

  function offer(id:string,title:string,description:string,options:{label:string; action:()=>void}[]) {
    if(panel.open)return
    const card=el('approach')
    if(offering===id && !card.hidden)return
    offering=id
    const heading=document.createElement('strong')
    heading.textContent=title
    card.replaceChildren(heading)
    if(description)for(const line of description.split('\n'))card.append(paragraph(line))
    const actions=document.createElement('div')
    for(const option of options)actions.append(button(option.label,option.action))
    card.append(actions)
    card.hidden=false
  }

  function enterGame(game:Game) {
    dismiss()
    if(!walking)setWalk(true)
    if(game.game_id==='flower_collection'){
      visitRoom(petals().held.length?'corridor_01':'rear_left_gazebo_01')
      showGame(game)
      return
    }
    visitRoom(game.room_id)
    if(progress.done(game))showGame(game)
    else {
      postponed.delete(game.game_id)
      promptGame(game)
    }
  }

  function promptGame(game:Game) {
    if(progress.done(game)&&game.game_id!=='lotus_boat_game')return showGame(game)
    if(postponed.has(game.game_id))return
    const board=game.game_id==='lotus_boat_game'
    offer(game.game_id,board?'登舟':game.title,
      board?'登上小舟，采集荷花、荷叶和莲蓬。':game.game_id==='wine_tea_game'?'可先点击桌上的杯子，辨认酒杯与茶杯。':'',[
        {label:board?'登舟':'开始',action:()=>{
          hideOffer()
          if(board)startBoat(game)
          else showGame(game)
        }},
        {label:'稍后',action:()=>{postponed.add(game.game_id);hideOffer()}},
      ])
  }

  const tableQuests=[
    ['wine_tea_game','wine_table_01'],['study_poem_puzzle','study_desk_01'],
  ] as const
  function refreshNearby() {
    renderFlowers()
    deckTools()
    if(panel.open || garden.rocking){hideOffer();return}
    if(!walking){hideOffer();return}
    if(boatActive)return sailingOffer()
    if(observing)return hideOffer()
    for(const [key,id] of tableQuests){
      if(garden.distanceTo(id)>2.7)postponed.delete(key)
    }
    if(garden.distanceTo('boat_01')>3.45)postponed.delete('lotus_boat_game')
    if(currentRoom!=='rear_center_boudoir_01')postponed.delete('boudoir_search_game')
    if(currentRoom!=='observation_deck_01')postponed.delete('landscape_observation_game')
    if(winePicking && currentRoom==='front_center_wine_tea_room_01'){
      const game=games.get('wine_tea_game')!
      const current=drinkQuestion(game)
      if(current){
        offer('cup-selection-'+current.index,'请选择茶杯/酒杯',current.cloze,[
          {label:'展开题目',action:()=>drinks(game)},
        ])
        return
      }
    }
    if(currentRoom==='rear_center_boudoir_01'){
      const game=games.get('boudoir_search_game')!
      if(!progress.done(game)){
        if(boudoirActive){carryPrompt(game);return}
        if(!postponed.has(game.game_id)){promptGame(game);return}
      }
    }
    const drops=petals().drops
    for(const kind of flowerSpecies){
      const position=drops[kind]
      if(position && garden.distanceToGround(position)<1.75){
        offer('pickup-'+kind,'落地的'+kind,'',[{label:'拾取'+kind,action:()=>pickupFlower(kind)}])
        return
      }
    }
    if(!boatActive && garden.distanceTo('boat_01')<3.25 && currentRoom!=='front_center_wine_tea_room_01'){
      const game=games.get('lotus_boat_game')!
      if(!postponed.has(game.game_id)){promptGame(game);return}
    }
    const flower=games.get('flower_collection')!
    if(currentRoom==='observation_deck_01' && offering==='landscape_observation_game')return
    if(!garden.inRearGarden())postponed.delete(flower.game_id)
    else if((!currentRoom || currentRoom==='rear_left_gazebo_01') && !progress.hasStage('flower_started') && !postponed.has(flower.game_id) && !progress.done(flower)){
      promptGame(flower)
      return
    }
    for(const [key,id] of tableQuests){
      const game=games.get(key)!
      if(currentRoom===game.room_id && garden.distanceTo(id)<(key==='wine_tea_game'?2.35:1.65) && !progress.done(game) && !postponed.has(key)){
        promptGame(game)
        return
      }
    }
    hideOffer()
  }
  garden.onPosition=refreshNearby

  function paperState(game:Game) {
    const state=progress.stage(game.interaction_group_id,{matched:[] as number[],held:0})
    if(state.held===76||state.matched.includes(76)){
      state.matched=[...new Set(state.matched.map(n=>n===76?2:n))]
      if(state.held===76)state.held=2
      if(state.matched.includes(state.held))state.held=0
      if(state.matched.length===boudoirCases.length){progress.finish(game);renderGuide()}
      progress.update()
    }
    return state
  }
  const paperSources=['incense_burner_04','dressing_table_01','canopy_bed_01','standing_lamp_07']
  function carryPrompt(game:Game) {
    const state=paperState(game)
    const remaining=boudoirCases.findIndex(c=>!state.matched.includes(c.row))
    const help={label:'提示',action:()=>{
      const index=state.held?boudoirCases.findIndex(c=>c.row===state.held):remaining
      const key=(state.held?'place':'find')+index
      const hints=progress.stage('room_hints',[] as string[])
      if(!hints.includes(key)){
        if(!progress.spendHint())return message('提示已用完，完成任务可再获得一次')
        hints.push(key)
        progress.update()
        renderCounters()
      }
      const clues=state.held?[
        '“枕簟”指枕头与凉席。往屋子中央的床榻走，点击架子床。',
        '“瑞脑”是香料，“金兽”是兽形香炉。靠近书案上的香炉查看。',
        '“香冷”与“梳头”皆是线索。试着找找妆台上的香盒或梳子。',
        '“宝奁”是盛放妆具的匣子。在铜镜旁找带提梁和抽屉的镜匣。'
      ]:[
        '往床榻左边的书案走，靠近案上的香炉查看。',
        '靠近摆着铜镜的妆台查看。',
        '往屋子中间走，靠近床榻查看。',
        '沿着书案和妆台之间的墙找一盏落地灯。'
      ]
      dialogGroup=game.game_id
      open('妆奁寻物 · 提示')
      body.append(paragraph(clues[index],'study-clue'),button('继续寻找',dismiss))
    }}
    if(state.held){
      offer('paper-held-'+state.held,'携带的词笺',
        source.get(state.held)!.original_text+'\n走近并点击词句所写的物件。',[help])
      return
    }
    const nearby=boudoirCases.map((item,index)=>({item,id:paperSources[index]}))
      .filter(({item,id})=>!state.matched.includes(item.row)&&garden.distanceTo(id)<1.1)
      .sort((a,b)=>garden.distanceTo(a.id)-garden.distanceTo(b.id))[0]
    if(nearby){
      offer('paper-'+nearby.item.row,'发现词笺','',
        [{label:'拾取词笺',action:()=>takePaper(game,nearby.id)},help])
    } else offer('paper-search','妆奁寻物',`已归位 ${state.matched.length} / ${boudoirCases.length}。\n走近闺阁中的物件找词笺。`,[help])
  }

  function takePaper(game:Game,id:string) {
    const state=paperState(game)
    const clue=boudoirCases[paperSources.indexOf(id)]
    if(state.held || !clue || state.matched.includes(clue.row) || garden.distanceTo(id)>1.25)return
    state.held=clue.row
    progress.update()
    hideOffer()
    carryPrompt(game)
  }

  function matchBoudoir(game:Game,item:Item,partId?:string) {
    dialogGroup=game.game_id
    if(currentRoom!==game.room_id || garden.distanceTo(item.asset_id)>1.42)return message('请走近这件物品')
    const table=item.asset_id==='dressing_table_01'
    const state=paperState(game)
    const matches=(row:number)=>{
      const clue=boudoirCases.find(q=>q.row===row)
      if(!clue)return false
      if(clue.label!=='梳妆镜台')return item.imagery_tags.includes(clue.label)
      if(table)return true
      if(row===39)return item.asset_id.startsWith('comb_')||item.display_name_zh==='香盒'
      return row===40 && item.display_name_zh==='梳妆镜匣'
    }
    if(table && (!boudoirActive || !state.held)){
      if(boudoirActive && !state.matched.includes(73)){
        progress.unlock(item.verse_ids,game.interaction_group_id)
        renderCounters()
        takePaper(game,item.asset_id)
        if(state.held)return
      }
      itemCard(item,true)
      if(!boudoirActive)body.append(button('开始寻物',()=>boudoir(game)))
      return
    }
    if(!boudoirActive){
      itemCard(item,state.matched.some(matches))
      body.append(button('开始寻物',()=>boudoir(game)))
      return
    }
    if(!state.held){
      if(item!==bed||!state.matched.includes(2))takePaper(game,item.asset_id)
      if(!state.held)itemCard(item,state.matched.some(matches))
      return
    }
    const clue=boudoirCases.find(q=>q.row===state.held)
    if(!clue || !matches(clue.row)){
      itemCard(item,false)
      body.prepend(paragraph('这张词笺描写的是另一件物品','study-clue'))
      body.append(button('继续寻找',dismiss))
      return
    }
    const found=source.get(clue.row)!
    state.matched.push(clue.row)
    state.held=0
    if(table)progress.unlock(item.verse_ids,game.interaction_group_id)
    progress.unlock(clue.row===2?[...bed.verse_ids,source.get(76)!.verse_id]:[found.verse_id],game.interaction_group_id)
    renderCounters()
    hideOffer()
    open(item.display_name_zh)
    portrait(item)
    body.append(paragraph('词笺已归位 · '+found.original_text))
    const last=state.matched.length===boudoirCases.length
    if(last){progress.finish(game);renderGuide()}
    correct(()=>{
      if(last){finish(game);body.prepend(paragraph('完成任务，获得 1 次提示','reward'))}
      else {dismiss();carryPrompt(game)}
    })
  }

  function boudoir(game:Game) {
    dialogGroup=game.game_id
    boudoirActive=true
    dismiss()
    carryPrompt(game)
  }

  function study(game: Game) {
    dialogGroup=game.game_id
    const state=progress.stage(game.interaction_group_id,{index:0,phase:'title',chosen:[] as string[],order:[] as string[],penaltyUntil:0,hints:[] as string[]})
    state.hints??=[]
    if (state.chosen.some(id=>typeof id !== 'string')) state.chosen=[]
    const possible=(game.question_verse_ids??game.unlock_verse_ids).map(id=>verses.get(id)!).sort((a,b)=>a.source_row_id-b.source_row_id)
    const questions=[...new Map(possible.map(verse=>[verse.poem_id,verse])).values()].slice(0,4)
    const question=questions[state.index]
    if (!question) return finish(game)
    open(game.title)
    body.append(paragraph(`第 ${state.index+1} / ${questions.length} 题`,'muted'))
    const wait = () => {
      if (performance.timeOrigin+performance.now()<state.penaltyUntil) {
        message('稍候两秒再试')
        return true
      }
      return false
    }
    const fail = () => { state.penaltyUntil=Date.now()+2000;progress.update();message('罚时两秒') }
    const lines=poetry.verses.filter(v=>v.poem_id===question.poem_id).sort((a,b)=>a.order-b.order)
    const hintId=question.poem_id+'/'+state.phase
    const clue=state.phase==='title'
      ? [
        '留意开篇的“天接云涛”。词人梦见天海相接、云涛翻涌，天帝问她归向何处，她才答以路远日暮，感叹一身诗才无处施展。',
        '开篇写红藕香残、玉簟生凉，接着写独上兰舟，抬头盼雁传书。结尾的“两处闲愁”与词牌里的“一”遥相呼应。',
        '题目里藏着写信的地点和收信的人。词人夜宿昌乐馆，听着微雨想起与姊妹惜别，想托过雁寄书。',
        '同是《蝶恋花》，这一首从暖雨晴风、柳眼梅腮写起。春心已动却无人共饮吟诗，入夜只好独自拨弄灯花。'
      ][state.index]
      : question.poem_title.includes('晚止昌乐馆')
        ? '依次找泪湿的罗衣、孤馆外的微雨、送别时的酒盏、托书远去的过雁。'
        : '按意象排列 · '+lines.map(line=>line.imagery_terms.find(t=>!t.startsWith('情绪'))??line.primary_imagery??line.original_text.slice(0,3)).join(' → ')
    body.append(button('提示',()=>{
      if(!state.hints.includes(hintId)){
        if(!progress.spendHint())return message('提示已用完，完成任务可再获得一次')
        state.hints.push(hintId)
        progress.update()
        renderCounters()
      }
      study(game)
    }))
    if(state.hints.includes(hintId))body.append(paragraph(clue,'study-clue'))
    if (state.phase==='title') {
      body.append(paragraph(question.original_text,'quoted'))
      const titles=[...new Set(questions.map(q=>q.poem_title))].sort()
      for(const title of titles)body.append(button('《'+title+'》',()=>{
        if(wait())return
        if(title!==question.poem_title)return fail()
        state.phase='order'
        progress.update()
        correct(()=>study(game))
      }))
    } else {
      body.append(paragraph('《'+question.poem_title+'》','quoted'))
      body.append(paragraph('依整首词的原序选取残笺','muted'))
      for (const id of state.chosen) body.append(paragraph(verses.get(id)!.original_text))
      const ids=lines.map(line=>line.verse_id)
      if(state.order?.length!==ids.length||!ids.every(id=>state.order.includes(id))){
        const order=ids.slice()
        for(let i=order.length-1;i>0;i--){
          const j=Math.floor(Math.random()*(i+1))
          ;[order[i],order[j]]=[order[j],order[i]]
        }
        if(order.length>2 && (order.every((id,i)=>id===ids[i])||order.every((id,i)=>id===ids[ids.length-1-i])))
          order.push(order.shift()!)
        state.order=order
        progress.update()
      }
      for (const id of state.order) {
        const line=verses.get(id)!
        if (state.chosen.includes(line.verse_id))continue
        body.append(button(line.original_text,()=>{
          if(wait())return
          if(line.verse_id!==lines[state.chosen.length].verse_id)return fail()
          state.chosen.push(line.verse_id)
          if(state.chosen.length===lines.length){
            progress.unlock(lines.map(v=>v.verse_id),game.interaction_group_id)
            renderCounters()
            state.index++;state.phase='title';state.chosen=[]
          }
          progress.update()
          correct(()=>study(game))
        },'line'))
      }
    }
  }

  function wineState(game:Game) {
    return progress.stage(game.interaction_group_id,{index:0,penaltyUntil:0})
  }

  function drinkQuestion(game:Game) {
    const index=wineState(game).index
    const next=drinkCases[index]
    if(!next)return null
    const [row,answer]=next
    const verse=source.get(row)!
    return {index,answer,verse,cloze:verse.original_text.replace(answer,'〔　〕')}
  }

  function drinks(game:Game) {
    dialogGroup=game.game_id
    const question=drinkQuestion(game)
    winePicking=false
    hideOffer()
    if(!question)return finish(game)
    open(game.title)
    body.append(paragraph(`第 ${question.index+1} / ${drinkCases.length} 题 · 《${question.verse.poem_title}》`,'muted'),
      paragraph(question.cloze,'quoted'),
      button('请选择茶杯/酒杯',()=>{
        winePicking=true
        dismiss()
        refreshNearby()
      }))
  }

  function answerDrink(game:Game,item:Item) {
    const question=drinkQuestion(game)
    if(!question)return
    const state=wineState(game)
    if(Date.now()<(state.penaltyUntil??0))return message('罚时中，请稍候再选')
    const picked=item.action==='answer_tea'?'茶':'酒'
    if(picked!==question.answer){
      state.penaltyUntil=Date.now()+2000
      progress.update()
      itemCard(item,false)
      body.prepend(paragraph('杯盏选错，罚时 2 秒','study-clue'))
      body.append(button('重新选杯',dismiss))
      return
    }
    state.index++
    state.penaltyUntil=0
    progress.unlock([question.verse.verse_id],game.interaction_group_id)
    renderCounters()
    itemCard(item,false)
    body.querySelector('.muted')?.remove()
    body.append(paragraph(question.verse.original_text))
    if(state.index===drinkCases.length){
      winePicking=false
      progress.finish(game)
      renderGuide()
    }
    correct(()=>{
      drinks(game)
      if(progress.done(game))body.prepend(paragraph('完成任务，获得 1 次提示','reward'))
    })
  }

  function flowerCard(kind:Species){
    const tree=manifest.items.find(i=>i.action==='shake_plant' && i.flower_species===kind)!
    const ids=[...new Set([...tree.verse_ids,...poetry.verses.filter(v=>v.original_text.includes(kind)).map(v=>v.verse_id)])]
    itemCard(tree,true,kind,ids)
  }

  function petals() {
    const game=games.get('flower_collection')!
    const state=progress.stage(game.interaction_group_id,{held:[] as Species[],placed:[] as Species[],drops:{} as Partial<Record<Species,DropPoint>>})
    state.drops??={}
    return state
  }
  const vaseByFlower=new Map(manifest.items.filter(item=>item.action==='place_flower' && item.flower_species).map(item=>[item.flower_species as Species,item.asset_id]))
  function renderFlowers(){
    flowers.hidden=!walking || boatActive || observing || !progress.hasStage('flower_started') ||
      progress.done(games.get('flower_collection')!) || !!currentRoom && !['rear_left_gazebo_01','corridor_01'].includes(currentRoom)
    if(flowers.hidden)return
    const state=petals()
    const summary=flowerSpecies.map(k=>k+' · '+(state.placed.includes(k)?'已入瓶':state.held.includes(k)?'已拾取':state.drops[k]?'待拾取':'待采集'))
    const key=summary.join('/')
    if(flowers.dataset.key===key)return
    flowers.dataset.key=key
    const title=document.createElement('strong')
    title.textContent='采花插瓶　已采 '+(state.held.length+state.placed.length)+' / '+flowerSpecies.length+' 种'
    flowers.replaceChildren(title,...summary.map(s=>paragraph(s)))
  }
  function restoreFlowers() {
    const state=petals()
    for(const kind of flowerSpecies){
      const drop=state.drops[kind]
      if(drop)garden.props.drop(kind,drop,false)
      if(state.placed.includes(kind)){
        const vase=vaseByFlower.get(kind)
        if(vase)garden.planted(kind,vase)
      }
    }
  }
  function pickupFlower(kind:Species) {
    const state=petals()
    const position=state.drops[kind]
    if(!position || garden.distanceToGround(position)>1.85)return message('请走近落地的花枝')
    if(!garden.props.take(kind))return message('花枝正在落下')
    delete state.drops[kind]
    state.held.push(kind)
    progress.update()
    message('已拾取'+kind+'花枝')
    hideOffer()
    refreshNearby()
  }
  garden.onPropPick=id=>{
    if(flowerSpecies.includes(id as Species))pickupFlower(id as Species)
  }
  function flowerGame(game:Game,item?:Item) {
    dialogGroup=game.game_id
    progress.stage('flower_started',true)
    renderFlowers()
    progress.update()
    const state=petals()
    const species=item?.flower_species as Species|undefined
    if(item && species){
      if(item.action==='shake_plant' && (state.held.includes(species)||state.drops[species]||garden.distanceTo(item.asset_id)>2.45)){
        itemCard(item,false,species)
        body.append(paragraph(state.held.includes(species)?'已拾取，前往听雨长廊插花。':state.drops[species]?'请拾取落地的花枝。':'走近花木，点击摇落花枝。'))
        return
      }
      if(garden.distanceTo(item.asset_id)>(item.action==='shake_plant'?2.45:1.7))
        return message(item.action==='shake_plant'?'请步行靠近花木':'请走近花瓶')
      if(item.action==='shake_plant'){
        garden.shake(item.asset_id)
        const point=garden.dropPoint(item.asset_id)
        state.drops[species]=point
        const box=garden.assetBox(item.asset_id)
        const middle=box.getCenter(garden.camera.position.clone())
        const branchHeight=Math.min(box.max.y-.08, Math.max(point[1]+.18,middle.y))
        garden.props.drop(species,point,true,[middle.x,branchHeight,middle.z])
        progress.update()
        refreshNearby()
        return
      }
      if(item.action==='place_flower'){
        if(state.placed.includes(species))return message('这只花瓶已插入'+species)
        const index=state.held.indexOf(species)
        if(index<0){
          itemCard(item,false)
          body.append(paragraph('这只花瓶需要'+species+'花枝'))
          return
        }
        state.held.splice(index,1)
        state.placed.push(species)
        garden.planted(species,item.asset_id)
        progress.update()
        const done=flowerSpecies.every(kind=>state.placed.includes(kind))
        if(done){progress.finish(game);renderGuide()}
        renderFlowers()
        flowerCard(species)
        if(done)body.prepend(paragraph('插花完成，获得 1 次提示','reward'),button('查看插花场景词集',()=>showGame(game)))
        return
      }
    }
    open(game.title)
    if(currentRoom==='rear_left_gazebo_01')body.append(paragraph('从凉亭向前走，沿石径进入庭院。','reward'))
    body.append(paragraph('点击花木摇落花枝，走近拾取，再到听雨长廊插入对应的花瓶。'))
    for(const kind of flowerSpecies)body.append(paragraph(`${kind}　${state.placed.includes(kind)?'已入瓶':state.held.includes(kind)?'已拾取':state.drops[kind]?'待拾取':'待采集'}`))
    body.append(button('前往听雨长廊',()=>{dismiss();visitRoom('corridor_01')}),button('继续采花',()=>{
      dismiss()
      if(currentRoom==='rear_left_gazebo_01')message('向前走，沿石径进入庭院采花。')
    }))
  }

  type Lotus=typeof lotusKinds[number]
  const pools:Record<Lotus,Verse[]>={
    荷花:poetry.verses.filter(v=>/荷花|莲花|藕花|红藕|菡萏|芙蕖/.test(v.original_text)),
    荷叶:poetry.verses.filter(v=>/荷叶|藕叶|莲叶/.test(v.original_text)),
    莲蓬:poetry.verses.filter(v=>/莲蓬|莲子/.test(v.original_text)),
  }
  const assignments=new Map<string,Verse>()
  for(const kind of lotusKinds){
    const plants=manifest.items.filter(i=>i.action==='collect_lotus'&&i.imagery_tags.includes(kind))
      .sort((a,b)=>a.asset_id.localeCompare(b.asset_id,'en',{numeric:true}))
    plants.forEach((plant,i)=>{
      const pool=pools[kind]
      const verse=kind==='荷花'?pool.find(v=>v.source_row_id===(plant.red_lotus?47:18)):pool[i%pool.length]
      if(verse)assignments.set(plant.asset_id+kind,verse)
    })
  }
  function boatState(game:Game){
    const state=progress.stage(game.interaction_group_id,{collected:[] as string[],answers:[] as string[],errors:0})
    state.answers??=[]
    state.errors??=0
    return state
  }
  function boatVerses(game:Game){
    return lookup.get('boat_01')!.verse_ids.filter(id=>id!==source.get(47)!.verse_id || boatState(game).answers.includes('荷花'+id))
  }
  let dockSkipped=false
  function startBoat(game:Game){
    garden.board()
    progress.stage('sailed',{yes:false}).yes=true
    walking=boatActive=true
    dockSkipped=false
    updateMode()
    itemCard(lookup.get('boat_01')!,true,'小舟',boatVerses(game))
    body.prepend(paragraph('已登舟 · 驾舟靠近荷莲，点击不同植株，辨认与它相应的原句。','reward'))
    body.append(button('开始泛舟',dismiss))
    if(boatState(game).collected.length===3 && !progress.done(game)){
      progress.finish(game)
      renderGuide()
    }
  }

  function sailingOffer(){
    const game=games.get('lotus_boat_game')!
    const state=boatState(game)
    if(progress.done(game)){
      if(!garden.nearDock())dockSkipped=false
      if(garden.nearDock() && !dockSkipped){
        offer('land','已近临水亭','',[
          {label:'上岸',action:()=>{boatActive=false;garden.stopBoat();visitRoom(game.room_id)}},
          {label:'继续泛舟',action:()=>{dockSkipped=true;hideOffer();refreshNearby()}},
        ])
      }else hideOffer()
      return
    }
    const tally=lotusKinds.map(k=>k+' '+(state.collected.includes(k)?pools[k].length:pools[k].filter(v=>state.answers.includes(k+v.verse_id)).length)+'/'+pools[k].length).join('　')
    offer('lotus-'+tally,'泛舟采莲',tally,[{label:'望向下一株',action:()=>{
      const targets=manifest.items.flatMap(item=>lotusKinds.flatMap(kind=>{
        const v=assignments.get(item.asset_id+kind)
        return v && !state.collected.includes(kind)&&!state.answers.includes(kind+v.verse_id)?[{item,kind,d:garden.distanceTo(item.asset_id)}]:[]
      })).sort((a,b)=>a.d-b.d)
      const next=targets[0]
      if(next){
        garden.face(next.item.asset_id)
        message('前方约 '+next.d.toFixed(1)+' 米 · '+next.kind)
      }
    }}])
  }

  function collectLotus(game:Game,item:Item,material?:string,height?:number){
    dialogGroup=game.game_id
    const state=boatState(game)
    let kind:Lotus='荷叶'
    if(material && /petal|saffron/i.test(material)){
      if(!item.imagery_tags.includes('荷花'))return message('这朵还是花苞，请寻找开放的荷花')
      kind='荷花'
    }else if(item.imagery_tags.includes('莲蓬') && (!material || /foliage4/i.test(material) || height!==undefined && height>garden.assetBox(item.asset_id).max.y-.083))kind='莲蓬'
    else if(!material && item.imagery_tags.includes('荷花'))kind='荷花'
    const question=assignments.get(item.asset_id+kind)
    if(!question)return
    const ids=pools[kind].map(v=>v.verse_id)
    if(state.collected.includes(kind) || progress.done(game))return itemCard(item,true,kind,ids,kind)
    if(!boatActive){
      itemCard(item,false,kind,ids,kind)
      body.append(paragraph('请先靠近小舟登舟。'))
      return
    }
    if(garden.rocking)return
    if(!garden.canCollect(item.asset_id))return message('请驾舟靠近荷莲')
    const key=kind+question.verse_id
    if(state.answers.includes(key)){
      open(kind+' · 此处已答对')
      portrait(item,kind)
      body.append(paragraph(question.original_text),button('另寻一株',dismiss))
      return
    }
    const text=question.original_text
    const wrong=text.replace(/莲蓬|藕叶|莲子|荷叶|藕花|红藕/g,t=>({
      莲蓬:'藕叶',藕叶:'莲蓬',莲子:'荷叶',荷叶:'莲子',藕花:'梅花',红藕:'红梅'
    }[t]!))
    const distractors=[39,73,76,48,56,228]
    const distractor=source.get(distractors[(question.source_row_id+Number(item.asset_id.slice(6)))%distractors.length])!.original_text
    const word=kind==='莲蓬'?(text.includes('莲子')?'莲子':'莲蓬'):null
    const choices=word?['莲子','莲蓬','藕花']:[text,wrong,distractor]
    for(let i=choices.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1))
      ;[choices[i],choices[j]]=[choices[j],choices[i]]
    }
    open(kind)
    portrait(item,kind)
    if(word)body.append(paragraph('补全《'+question.poem_title+'》中的原句','muted'),paragraph(text.replace(word,'〔　　〕'),'quoted'))
    else body.append(paragraph('哪一句是描写'+kind+'的《'+question.poem_title+'》原文？','quoted'))
    for(const option of choices)body.append(button(option,()=>{
      if(option!==(word??text)){
        const reset=++state.errors>=2
        if(reset)state.errors=0
        progress.update()
        dismiss()
        hideOffer()
        garden.rockBoat(reset)
        message(reset?'连续答错两次，小舟返回起点':'小舟摇晃，再辨一辨原句')
        return
      }
      state.errors=0
      state.answers.push(key)
      if(question.source_row_id===47)progress.unlock([question.verse_id],game.interaction_group_id)
      const collected=ids.every(id=>state.answers.includes(kind+id))
      if(collected){
        state.collected.push(kind)
        progress.unlock(ids,game.interaction_group_id)
      }
      const final=state.collected.length===lotusKinds.length
      if(final)progress.finish(game)
      progress.update()
      renderGuide()
      correct(()=>{
        if(!collected){dismiss();message('这句已记下，请寻找另一株'+kind);return}
        itemCard(item,true,kind+' · 已采集',ids,kind)
        if(final)body.prepend(paragraph('泛舟采莲已完成，获得 1 次提示。靠近临水亭即可上岸。','reward'),
          button('查看泛舟场景词集',()=>showGame(game)))
        body.append(button('继续泛舟',dismiss))
      })
    },'line'))
  }

  function deckState(){
    const state=progress.stage<{observed?:string[],index?:number}>(deckGame.interaction_group_id,{observed:[]})
    if(!state.observed){
      state.observed=state.index===1?['peaks']:[]
      if(state.observed.length)progress.unlock(idsFor(tasks[0]),deckGame.interaction_group_id)
      progress.update()
    }
    return state.observed
  }
  function idsFor(t:typeof tasks[number]){return t.rows.map(n=>source.get(n)!.verse_id)}
  function pending(){return tasks.find(t=>!deckState().includes(t.id))}
  const env=garden.observatory
  function traceTarget(){
    const t=pending()
    if(!observing||!t||env.time!==t.time||env.weather!==t.weather){guide.hidden=true;return}
    const target=targets[t.id],camera=garden.walkCamera
    camera.updateMatrixWorld()
    const p=target.center.clone().project(camera)
    const view=stage.getBoundingClientRect()
    const behind=p.z>1
    const x=behind?-Math.sign(p.x)*1.1:p.x,y=behind?0:p.y
    const scale=view.height*camera.projectionMatrix.elements[5]/camera.position.distanceTo(target.center)
    const w=Math.min(view.width*.19,Math.max(54,target.w*scale+18))
    const h=Math.min(view.height*.19,Math.max(48,target.h*scale+18))
    guide.hidden=false
    guide.style.width=w+'px';guide.style.height=h+'px'
    guide.style.left=Math.max(w/2+5,Math.min(view.width-w/2-5,(x+1)*view.width/2))+'px'
    guide.style.top=Math.max(h/2+5,Math.min(view.height-h/2-5,(1-y)*view.height/2))+'px'
    guide.textContent=Math.abs(x)>.95?(x>0?'→':'←'):Math.abs(y)>.95?(y>0?'↑':'↓'):''
    guideFrame=requestAnimationFrame(traceTarget)
  }
  el('hint-budget').onclick=()=>{
    const t=pending()
    if(!observing||!t)return
    if(env.time!==t.time||env.weather!==t.weather)return weatherPanel()
    const hints=progress.stage('skyHints',[] as string[])
    if(!hints.includes(t.id)){
      if(!progress.spendHint())return message('提示已用完，完成其他任务可再获得一次')
      hints.push(t.id);progress.update();renderCounters()
    }
    cancelAnimationFrame(guideFrame)
    traceTarget()
    stage.focus()
    message('转动视角，让虚线框进入中央观景框。视线受挡时可回到观景位。')
  }
  function nearDesk(){return env.active&&garden.distanceTo('overlook_song_table_01')<1.25}
  function deckTools(){
    const dark=env.group.visible?env.time==='夜晚':night
    const timeButton=el('time')
    if(timeButton.getAttribute('aria-pressed')!==String(dark)){
      timeButton.textContent=dark?'天明':'入夜'
      timeButton.setAttribute('aria-pressed',String(dark))
    }
    el<HTMLButtonElement>('hint-budget').disabled=!observing
    el('deck-tools').hidden=!env.active
    el('weather').hidden=!nearDesk()
    el('capture').hidden=el('aim-help').hidden=!observing
  }
  function instruction(){
    if(!observing)return
    const t=pending()
    if(!t)return
    const next=env.weather!==t.weather||env.time!==t.time
    hint.textContent=`${deckState().length+1} / ${tasks.length} · ${t.name}　${t.time} · ${t.weather}　${next?'请到长案旁按 E 切换观测环境。':t.tip+' 按 E 观测。'}`
  }
  function weatherPanel(){
    if(!nearDesk())return message('请先走近观景台的长案')
    dialogGroup=deckGame.game_id
    open('切换观测环境')
    let time=env.time,weather=env.weather
    const target=progress.done(deckGame)?null:pending()
    if(target)body.append(paragraph(target.name+' · 请选择'+target.time+'，天气选「'+target.weather+'」。'+target.tip,'reward'))
    function row(title:string,choices:string[],value:string,choose:(v:string)=>void){
      const line=document.createElement('div')
      line.className='weather-options'
      for(const c of choices){
        const option=button(c,()=>{
          choose(c)
          for(const b of line.children)b.setAttribute('aria-pressed',String(b===option))
        })
        option.setAttribute('aria-pressed',String(value===c))
        line.append(option)
      }
      body.append(paragraph(title,'muted'),line)
    }
    row('时辰',['清晨','白昼','黄昏','夜晚'],time,v=>time=v)
    row('天候',['晴','雨','大风','雾','霜露','雪'],weather,v=>weather=v)
    const apply=()=>{
      env.set(time,weather)
      deckTools()
      dismiss()
      if(!observing&&target)observe(deckGame)
      instruction()
      message(time+' · '+weather+'　'+(target?.id==='dew'?'请看书册旁的桌角。':'可靠近围栏观测天象。'))
    }
    const actions=document.createElement('div')
    actions.className='weather-options'
    actions.append(button('应用环境',apply),button('恢复默认',()=>{time='白昼';weather='晴';apply()}))
    body.append(actions)
  }
  function observe(game:Game){
    if(!env.active)return enterGame(game)
    if(!observing)garden.deckView()
    clearTimeout(messageTimer)
    el('toast').hidden=true
    dialogGroup=game.game_id
    hideOffer()
    dismiss()
    observing=true
    frame.hidden=false
    deckTools()
    instruction()
  }
  function capture(){
    if(!observing||!env.active||frame.hidden||panel.open)return
    const task=pending()
    if(!task)return
    if(env.weather!==task.weather||env.time!==task.time)return weatherPanel()
    if(!env.ready)return message('天色正在变化，请稍候再观测')
    const result=env.check(task.id,garden.walkCamera,frame,garden.renderer.domElement)
    if(!result.ok){
      if(nearDesk()&&result.framed===0&&garden.walkCamera.getWorldDirection(garden.walkCamera.position.clone()).y<-.24)return weatherPanel()
      return message(result.framed>=5?'视线受挡，请移步到外栏开阔处。':'景物还未入框。'+task.tip)
    }
    const ids=idsFor(task)
    guide.hidden=true
    cancelAnimationFrame(guideFrame)
    deckState().push(task.id)
    progress.unlock(ids,deckGame.interaction_group_id)
    const last=!pending()
    if(last){
      stopObservation();updateMode()
      progress.finish(deckGame);renderGuide()
    }else instruction()
    renderCounters()
    dialogGroup=deckGame.game_id
    displayVerses(task.name+' · 观测成功',ids)
    body.prepend(button(last?'完成观测':'继续观测',dismiss))
    if(last)body.prepend(paragraph('十二景已齐，点击长案上的《漱玉词》查看场景词集。','reward'))
  }
  el('weather').onclick=weatherPanel
  el('capture').onclick=capture
  el('aim-help').onclick=()=>{garden.deckView();deckTools();stage.focus()}
  garden.onTable=weatherPanel
  garden.onBook=()=>{
    if(progress.done(deckGame))showGame(deckGame)
    else message('完成望月寻景后，可翻阅这本《漱玉词》。')
  }
  window.addEventListener('keydown',event=>{
    if(event.repeat||event.key.toLowerCase()!=='e'||!env.active||panel.open||finale.open)return
    if(observing)capture()
    else if(nearDesk())weatherPanel()
  })

  const stats = await garden.load(showProgress)
  entryRequested.then(()=>{
    loading.hidden=true
    el('experience').inert=false
    beginVisit()
    cover.inert=true
    cover.classList.add('entering')
    window.setTimeout(()=>{cover.hidden=true;renderCounters()},1500)
  })
  restoreFlowers()
  stage.dataset.loaded='true'
  stage.dataset.nodes=String(stats.nodes)
  stage.dataset.interactions=String(stats.interactions)
  renderGuide()
  deckTools()
  refreshNearby()
}

for(const id of ['retry-load','retry-graphics'])el(id).addEventListener('click',()=>location.reload())
start().catch(error=>{
  meter.hidden=true
  el('loading').hidden=false
  enter.hidden=true
  el('load-copy').textContent = '庭院载入失败。'+String(error instanceof Error ? error.message : error)
  el('loading').setAttribute('role','alert')
  el('retry-load').hidden=false
})



