import { assetUrl } from './payload'

export type Vec = [number, number, number]
export type Bounds = [Vec, Vec]
export type Item = {
  asset_id: string
  display_name_zh: string
  asset_category: string
  room_id: string
  interaction_type: 'game_trigger' | 'poem_card' | 'action_interaction'
  interaction_group_id: string
  game_id: string | null
  action: string
  imagery_tags: string[]
  verse_ids: string[]
  poem_ids: string[]
  flower_species?: string
  red_lotus?: boolean
  activation?: 'arrival'
  action_after_completion?: string
}
export type Verse = {
  verse_id: string; poem_id: string; poem_title: string; original_text: string
  collection: string; imagery: string[]; imagery_terms: string[]; primary_imagery: string
  order: number; source_row_id: number
  room_ids: string[]; game_ids: string[]; asset_ids: string[]; interaction_group_ids: string[]
}
export type Game = {
  game_id: string; title: string; interaction_group_id: string; room_id: string
  question_verse_ids?: string[]; unlock_verse_ids: string[]; recommended_verse_ids: string[]
}
export type Manifest = {
  items: Item[]
  games: Game[]
  completion_entries: { game_id: string; asset_id: string | null; entry: string }[]
}
export type Room = { room_id: string; display_name_zh: string; focus: Vec; spawn?: Vec; zones: Bounds[] }
export type Locations = {
  spawn: Vec
  rooms: Record<string, Room>
  navigation: { origin: [number, number]; spacing: number; width: number; depth: number; heights: (number | null)[]; blocked: number[]; water: number[] }
}
export async function readData<T>(name: string): Promise<T> {
  if(location.protocol==='file:') {
    const value=window.courtyardData?.[name]
    if(value===undefined)throw new Error('缺少离线数据 '+name)
    return value as T
  }
  const response = await fetch(assetUrl('data/' + name + '.json'))
  if (!response.ok) throw new Error('无法读取 ' + name)
  return response.json()
}

export class Progress {
  private readonly key = 'yian.courtyard.progress.v1'
  private state: { games: string[]; verses: string[]; stages: Record<string, unknown>; hints?:number; sources?:Record<string,string[]> } = { games: [], verses: [], stages: {}, hints:2 }
  constructor() {
    try {
      const saved = JSON.parse(localStorage.getItem(this.key) ?? 'null')
      if (Array.isArray(saved?.games) && Array.isArray(saved?.verses) && saved?.stages && typeof saved.stages === 'object') this.state = saved
    } catch { /* Access can be restricted in a private browser. */ }
  }
  private save() {
    try { localStorage.setItem(this.key, JSON.stringify(this.state)) } catch { /* In-memory progress is still usable. */ }
  }
  stage<T>(group: string, initial: T): T {
    if (!(group in this.state.stages)) this.state.stages[group] = initial
    return this.state.stages[group] as T
  }
  update() { this.save() }
  reset() {
    this.state = { games: [], verses: [], stages: {}, hints:2 }
    this.save()
  }
  done(game: Game) { return this.state.games.includes(game.interaction_group_id) }
  unlocked(id: string) { return this.state.verses.includes(id) }
  get hints() { return this.state.hints ?? 2+this.state.games.length }
  spendHint() {
    if(this.hints<=0)return false
    this.state.hints=this.hints-1
    this.save()
    return true
  }
  hasStage(group:string) { return group in this.state.stages }
  trackLegacy(groups:Map<string,Set<string>>) {
    if (this.state.sources) return
    const sources:Record<string,string[]>={}
    const claimed=new Set<string>()
    for(const [group,ids] of groups){
      sources[group]=this.state.verses.filter(id=>ids.has(id))
      sources[group].forEach(id=>claimed.add(id))
    }
    sources.collection=this.state.verses.filter(id=>!claimed.has(id))
    this.state.sources=sources
    this.save()
  }
  expandGame(game:Game){
    const id=game.interaction_group_id
    this.state.hints=this.hints
    this.state.games=this.state.games.filter(g=>g!==id)
    this.state.stages[id]={observed:[],rewarded:true}
    this.save()
  }
  restart(group:string) {
    delete this.state.stages[group]
    if(this.state.games.includes(group))this.state.hints=Math.max(0,this.hints-1)
    this.state.games=this.state.games.filter(id=>id!==group)
    if(this.state.sources){
      delete this.state.sources[group]
      this.state.verses=[...new Set(Object.values(this.state.sources).flat())]
    }
    this.save()
  }
  private gatedVerse?:{id:string;stage:string;answer:string}
  requireVerse(id:string,stage:string,answer:string) { this.gatedVerse={id,stage,answer} }
  unlock(ids: string[], group='collection') {
    const gate=this.gatedVerse
    if(gate){
      const stage=this.state.stages[gate.stage] as {answers?:string[]}|undefined
      if(!this.state.games.includes(gate.stage)&&!stage?.answers?.includes(gate.answer))ids=ids.filter(id=>id!==gate.id)
    }
    const sources=this.state.sources??={}
    sources[group]=[...new Set([...(sources[group]??[]),...ids])]
    this.state.verses = [...new Set([...this.state.verses, ...ids])]
    this.save()
  }
  finish(game: Game) {
    if (!this.done(game)) {
      if(!(this.state.stages[game.interaction_group_id] as {rewarded?:boolean})?.rewarded)this.state.hints=this.hints+1
      this.state.games.push(game.interaction_group_id)
    }
    this.unlock(game.unlock_verse_ids,game.interaction_group_id)
  }
}
