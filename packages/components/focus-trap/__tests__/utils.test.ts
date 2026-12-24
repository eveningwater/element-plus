import { Suspense, defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  focusFirstDescendant,
  getEdges,
  obtainAllFocusableElements,
  tryFocus,
  useFocusReason,
} from '../src/utils'

describe('focus-trap utils', () => {
  const buildDOM = () => {
    const parser = new DOMParser()
    return parser.parseFromString(
      `
    <div class="root">
      <span>some val</span>
      <input class="focusable-input" />
      <span tabindex="0" class="focusable-span">other val</span>
      <span hidden tabindex="0"> hidden span</span>
      <input disabled />
      <input hidden />
    </div>
    `,
      'text/html'
    )
  }

  beforeEach(() => {
    const dom = buildDOM()

    Array.from(dom.children).forEach((child) => {
      document.body.appendChild(child)
    })
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('should be able to focus', () => {
    const focusable = obtainAllFocusableElements(document.body)
    expect(focusable).toHaveLength(2)
    expect(focusable[0].classList.contains('focusable-input')).toBeTruthy()
  })

  it('should be able to get focusable edge', () => {
    const [first, last] = getEdges(document.body)
    expect(first?.classList.contains('focusable-input')).toBeTruthy()
    expect(last?.classList.contains('focusable-span')).toBeTruthy()
  })

  it('should be able to focus on the first descendant', () => {
    expect(document.activeElement).toBe(document.body)
    const focusable = obtainAllFocusableElements(document.body)
    focusFirstDescendant(focusable)
    expect(document.activeElement).toBe(focusable[0])
  })

  describe('tryFocus', () => {
    it('should be focus the input element', () => {
      const input = document.querySelector('.focusable-input') as HTMLElement
      tryFocus(input)
      expect(document.activeElement).toBe(input)
    })

    it('should be focus the span element', () => {
      const span = document.querySelector('.focusable-span') as HTMLElement
      tryFocus(span)
      expect(document.activeElement).toBe(span)
    })

    it('should be focus the disabled input element', () => {
      const input = document.querySelector('[disabled]') as HTMLElement
      tryFocus(input)
      expect(document.activeElement).toBe(input)
    })

    it('should be focus the document body', () => {
      const input = document.querySelector('.focusable-input') as HTMLElement
      tryFocus(input)
      expect(document.activeElement).not.toBe(document.body)
      tryFocus(document.body)
      expect(document.activeElement).toBe(document.body)
    })

    it('should be focus the null element', () => {
      const activeElement = document.activeElement
      tryFocus(null)
      expect(document.activeElement).toBe(activeElement)
    })
  })

  describe('useFocusReason', () => {
    const Trap = defineComponent({
      setup() {
        useFocusReason()
        return () => h('div')
      },
    })

    let addSpy: ReturnType<typeof vi.spyOn>
    let removeSpy: ReturnType<typeof vi.spyOn>

    const countCalls = (spy: ReturnType<typeof vi.spyOn>, type: string) =>
      spy.mock.calls.filter(([name]: [string]) => name === type).length

    beforeEach(() => {
      addSpy = vi.spyOn(document, 'addEventListener')
      removeSpy = vi.spyOn(document, 'removeEventListener')
    })

    afterEach(() => {
      vi.restoreAllMocks()
    })

    it('should add document listeners only once for multiple traps', () => {
      const first = mount(Trap)
      const second = mount(Trap)

      expect(countCalls(addSpy, 'mousedown')).toBe(1)

      second.unmount()
      expect(countCalls(removeSpy, 'mousedown')).toBe(0)

      first.unmount()
      expect(countCalls(removeSpy, 'mousedown')).toBe(1)
    })

    it('should add document listeners again after the last trap was unmounted', () => {
      mount(Trap).unmount()
      expect(countCalls(removeSpy, 'mousedown')).toBe(1)

      const trap = mount(Trap)
      expect(countCalls(addSpy, 'mousedown')).toBe(2)

      trap.unmount()
      expect(countCalls(removeSpy, 'mousedown')).toBe(2)
    })

    it('should keep document listeners when a trap is unmounted before it was mounted', () => {
      const Pending = defineComponent({
        async setup() {
          useFocusReason()
          await new Promise(() => {})
          return () => h('div')
        },
      })

      const wrapper = mount(
        defineComponent({
          setup: () => () => h(Suspense, null, { default: () => h(Pending) }),
        })
      )

      wrapper.unmount()

      // setup ran but `onMounted` never did, so nothing should have been released
      expect(countCalls(removeSpy, 'mousedown')).toBe(0)

      const trap = mount(Trap)
      expect(countCalls(addSpy, 'mousedown')).toBe(1)

      trap.unmount()
      expect(countCalls(removeSpy, 'mousedown')).toBe(1)
    })
  })
})
