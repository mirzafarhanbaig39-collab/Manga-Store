import {it,expect,vi} from 'vitest'
import {render,screen,fireEvent} from '@testing-library/react'
import {Viewer} from './Library'
it('restores a bookmarked spread and reverses page turns for RTL',()=>{
 const props={id:'sample',images:['a','b','c','d'],Page:({index})=><span>Sheet {index}</span>,quality:'data'}
 const view=render(<Viewer {...props}/>)
 fireEvent.change(screen.getByLabelText('Reading mode'),{target:{value:'Spread'}})
 expect(screen.getByText('Sheet 1')).toBeVisible()
 fireEvent.click(screen.getByText('Left to right'))
 fireEvent.keyDown(document.body,{key:'ArrowLeft'})
 expect(screen.getByText('Sheet 2')).toBeVisible()
 fireEvent.click(screen.getByLabelText('Bookmark page'))
 view.unmount()
 render(<Viewer {...props}/>)
 expect(screen.getByText('Sheet 2')).toBeVisible()
 expect(screen.getByLabelText('Bookmark page')).toHaveAttribute('aria-pressed','true')
})
