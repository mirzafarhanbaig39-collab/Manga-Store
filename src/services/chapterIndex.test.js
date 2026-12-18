import {expect,it,vi} from 'vitest'
import {loadIndex,groupChapters,gapBetween,hosted} from './chapterIndex'
import {chapterFeed} from './mangadex'
vi.mock('./mangadex',()=>({chapterFeed:vi.fn()}))
const release=(chapter,id=chapter,externalUrl=null)=>({id,attributes:{chapter,externalUrl}})
it('groups numeric equivalents, preserves alternate releases and orders decimal numbers',()=>{
  const rows=groupChapters([release('10'),release('2.5'),release('1.50','ext','https://example.org'),release('1.5'),release('1.5'),release('2'),release('1')])
  expect(rows.map(x=>x.id)).toEqual(['1','1.5','2','2.5','10'])
  expect(rows[1].alternatives.map(x=>x.id)).toEqual(['ext'])
  expect(hosted(rows)).toHaveLength(5)
  expect(gapBetween(release('143'),release('4'))).toBe('Chapters 5–142')
  expect(gapBetween(release('1.5'),release('2'))).toBe('')
})
it('advances by raw releases, including unavailable and duplicate rows',async()=>{
  chapterFeed.mockResolvedValueOnce({received:3,total:5,chapters:[release('2'),release('2')]})
    .mockResolvedValueOnce({received:2,total:5,chapters:[release('1'),release('3')]})
  const {signal}=new AbortController()
  const result=await loadIndex('test','en',signal)
  expect(chapterFeed).toHaveBeenLastCalledWith('test',3,signal,'en')
  expect(result.chapters.map(c=>c.id)).toEqual(['1','2','3'])
})