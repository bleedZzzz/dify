import { userEvent } from 'vite-plus/test/browser'
import { render } from 'vitest-browser-react'
import PageRow from '../page-row'

// https://github.com/langgenius/dify/issues/46100: hover-only actions skip keyboard users.
it('exposes expansion and preview as named keyboard actions', async () => {
  const onPreview = vi.fn()
  const onToggle = vi.fn()
  const screen = await render(
    <PageRow
      checked={false}
      disabled={false}
      isPreviewed={false}
      onPreview={onPreview}
      onSelect={vi.fn()}
      onToggle={onToggle}
      row={{
        page: {
          page_id: 'page-1',
          page_name: 'Page 1',
          parent_id: 'root',
          page_icon: null,
          type: 'page',
          is_bound: false,
        },
        parentExists: false,
        depth: 0,
        expand: false,
        hasChild: true,
        ancestors: [],
      }}
      searchValue=""
      selectionMode="multiple"
      showPreview
      style={{ height: 28 }}
    />,
  )

  const checkbox = screen.getByRole('checkbox', { name: 'Page 1' })
  checkbox.element().focus()
  await userEvent.keyboard('{Tab}')

  const toggle = screen.getByTestId('notion-page-toggle-page-1')
  await expect.element(toggle).toHaveFocus()
  await expect.element(toggle).toHaveAccessibleName(/Page 1/)
  expect(toggle.element().getAttribute('aria-expanded')).toBe('false')
  await userEvent.keyboard('{Enter}')
  expect(onToggle).toHaveBeenCalledExactlyOnceWith('page-1')

  await userEvent.keyboard('{Tab}')
  const preview = screen.getByTestId('notion-page-preview-page-1')
  await expect.element(preview).toHaveFocus()
  await expect.element(preview).toHaveAccessibleName(/Page 1/)
  expect(preview.element().checkVisibility({ opacityProperty: true })).toBe(true)
  await userEvent.keyboard('{Enter}')
  expect(onPreview).toHaveBeenCalledExactlyOnceWith('page-1')
})
