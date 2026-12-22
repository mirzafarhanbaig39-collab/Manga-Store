import {useEffect,useState} from 'react'
import {fetchAniListMedia} from '../services/anilist'

const empty={featuredIds:[],customMedia:[],notes:{}}
export function useSpotlight(catalog,enabled,admin){
  const [settings,setSettings]=useState(empty)
  const [message,setMessage]=useState('')
  const [ready,setReady]=useState(false)
  useEffect(()=>{
    if(!enabled){setReady(false);setSettings(empty);return}
    const controller=new AbortController()
    const signal=controller.signal
    setReady(false)
    setMessage('')
    async function load(){
      const response=await fetch('/api/auth/spotlight',{signal})
      if(!response.ok)throw Error()
      const {featuredIds,notes}=await response.json()
      const known=new Set(Object.values(catalog).flat().map(m=>m.id))
      const customMedia=await Promise.all(featuredIds.filter(id=>!known.has(id)).map(id=>fetchAniListMedia(id,{signal}).catch(()=>null)))
      if(!signal.aborted){
        setSettings({featuredIds,notes:admin?notes||{}:{},customMedia:customMedia.filter(Boolean)})
        setReady(true)
      }
    }
    load().catch(()=>{if(!signal.aborted)setMessage('Cannot load published settings. Refresh before editing.')})
    return ()=>controller.abort()
  },[enabled,admin])
  async function publish(){
    setMessage('Publishing…')
    const {featuredIds,notes}=settings
    try{
      const response=await fetch('/api/auth/spotlight',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({featuredIds,notes})})
      if(!response.ok)throw Error()
      setMessage('Spotlight published.')
    }catch{setMessage('Could not publish. Check your session and select up to 12 titles.')}
  }
  return {settings,setSettings,message,ready,publish}
}
