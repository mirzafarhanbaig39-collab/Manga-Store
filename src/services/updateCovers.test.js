import {afterEach,expect,it,vi} from 'vitest'
import {updateCovers,coverUrl} from './updateCovers'

afterEach(()=>{
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

function manga(id,name){
  return {id,relationships:[{type:'cover_art',attributes:{fileName:name}}]}
}

it('batches unique IDs, matches unordered artwork and reuses fresh results',async()=>{
  vi.useFakeTimers()
  const fetchMock=vi.fn(async()=>({ok:true,json:async()=>({data:[
    manga('b','second.png'),manga('a','first.jpg'),manga('unrequested','other.jpg')
  ]})}))
  vi.stubGlobal('fetch',fetchMock)
  const covers=await updateCovers(['a','b','a'])
  const params=new URL(fetchMock.mock.calls[0][0],'https://example.com').searchParams
  expect(params.getAll('ids[]')).toEqual(['a','b'])
  expect(params.get('includes[]')).toBe('cover_art')
  expect(covers).toEqual({
    a:'https://uploads.mangadex.org/covers/a/first.jpg',
    b:'https://uploads.mangadex.org/covers/b/second.png'
  })
  expect(await updateCovers(['b'])).toEqual({b:covers.b})
  expect(fetchMock).toHaveBeenCalledTimes(1)
  vi.advanceTimersByTime(31*60000)
  await updateCovers(['a'])
  expect(fetchMock).toHaveBeenCalledTimes(2)
})

it('ignores missing and invalid cover relationships without losing valid ones',async()=>{
  vi.stubGlobal('fetch',vi.fn(async()=>({ok:true,json:async()=>({data:[
    {id:'missing'},manga('invalid','../file.jpg'),manga('valid','ok.jpg')
  ]})})))
  expect(await updateCovers(['missing','invalid','valid'])).toEqual({
    valid:'https://uploads.mangadex.org/covers/valid/ok.jpg'
  })
})

it('skips empty requests and retries temporary failures',async()=>{
  const request=vi.fn().mockResolvedValueOnce({ok:false,status:503})
    .mockResolvedValueOnce({ok:true,json:async()=>({data:[manga('retry','retry.jpg')]})})
  vi.stubGlobal('fetch',request)
  expect(await updateCovers([])).toEqual({})
  expect(request).not.toHaveBeenCalled()
  expect(await updateCovers(['retry'])).toEqual({})
  const {retry}=await updateCovers(['retry'])
  expect(decodeURIComponent(coverUrl(retry))).toBe('/api/cover?url=https://uploads.mangadex.org/covers/retry/retry.jpg.256.jpg')
  expect(coverUrl(retry,512)).toMatch(/512\.jpg$/)
})
