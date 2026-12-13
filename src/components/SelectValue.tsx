import { useLayoutEffect, useRef } from 'react'

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      /** Shows a copy of the chosen option inside a customizable `<select>` (HTML's `selectedcontent`). */
      selectedcontent: DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement>
    }
  }
}

/**
 * The closed face of a `.select` dropdown: put it first inside every `<select className="select">`.
 *
 * Browsers with customizable selects (`appearance: base-select`, Chrome 135 and later) otherwise
 * draw the chosen option in a built-in button that the page's CSS cannot reach, so a long option
 * pushes the chevron out of the field instead of ending in "…". Given this button, they copy the
 * chosen option into `selectedcontent`, which components.css can size. Other browsers ignore it
 * and keep their own dropdown.
 */
export function SelectValue() {
  const button = useRef<HTMLButtonElement>(null)

  // The browser copies the chosen option only when the choice changes, not when the option's text
  // does, so a language switch would leave the old language showing. Re-inserting the element is
  // what makes it copy again.
  useLayoutEffect(() => {
    const own = button.current
    const select = own?.parentElement
    if (!own || !(select instanceof HTMLSelectElement)) return
    const observer = new MutationObserver((records) => {
      if (!records.some((record) => !own.contains(record.target))) return
      const copy = own.querySelector('selectedcontent')
      if (copy) own.append(copy)
    })
    observer.observe(select, { childList: true, subtree: true, characterData: true })
    return () => observer.disconnect()
  }, [])

  return (
    <button ref={button} type="button" tabIndex={-1}>
      <selectedcontent />
    </button>
  )
}
