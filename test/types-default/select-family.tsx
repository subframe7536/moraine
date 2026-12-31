import { Combobox, MultiSelect, Select } from 'moraine'
import type {
  ComboboxProps,
  ComboboxT,
  MultiSelectProps,
  MultiSelectT,
  SelectProps,
  SelectT,
} from 'moraine'
import { For } from 'solid-js'
type Assert<T extends true> = T
type Equal<T, U> =
  (<V>() => V extends T ? 1 : 2) extends <V>() => V extends U ? 1 : 2 ? true : false

interface UserItem extends SelectT.Item<number> {
  email: string
}
interface BusinessItem extends SelectT.Item<string> {
  type: 'group'
  department: string
}
const items: Array<UserItem> = [{ value: 1, label: 'One', email: 'one@example.com' }]
const group: SelectT.Group<UserItem> = { type: 'group', label: 'Users', children: items }
const divRef = (element: HTMLDivElement) => element.focus()
const inputRef = (element: HTMLInputElement) => element.focus()

export type SelectFamilyPropAliases = [
  Assert<Equal<SelectProps<UserItem>, SelectT.Props<UserItem>>>,
  Assert<Equal<ComboboxProps<UserItem>, ComboboxT.Props<UserItem>>>,
  Assert<Equal<MultiSelectProps<UserItem>, MultiSelectT.Props<UserItem>>>,
]
;<Combobox
  items={items}
  itemRender={(state) => state.item.label}
  filterMethod={(_, item) => item.value === 1}
/>
;<MultiSelect items={items} />
;<Select items={items} ref={divRef} />
;<Combobox items={items} ref={divRef} inputRef={inputRef} />
;<MultiSelect items={items} ref={divRef} inputRef={inputRef} />
// @ts-expect-error Select has no inaccessible inner native input.
;<Select items={items} inputRef={inputRef} />
// Select renders the empty state of its list, so its style slots accept `empty`.
;<Select items={items} classes={{ empty: 'muted' }} styles={{ empty: { opacity: 0.5 } }} />
// @ts-expect-error MultiSelect always remains open after item selection.
;<MultiSelect items={items} closeOnSelect />
// @ts-expect-error Select and MultiSelect expose control, not root, as their styling slot.
;<Select items={items} classes={{ root: 'invalid' }} />
// @ts-expect-error Select and MultiSelect expose control, not root, as their styling slot.
;<MultiSelect items={items} styles={{ root: { width: '1px' } }} />
;<Select<BusinessItem>
  items={[
    { type: 'group', value: 'business', label: 'Business', department: 'sales' },
    {
      type: 'group',
      label: 'Departments',
      children: [{ type: 'group', value: 'engineering', label: 'Engineering', department: 'dev' }],
    },
  ]}
  itemRender={({ item }) => item.department}
/>

;<Combobox<UserItem>
  items={[group]}
  value={1}
  itemRender={({ item }) => item.email}
  itemProps={({ item }) => ({ title: item.email })}
  filterMethod={(query, item) => item.email.includes(query)}
  getItemLabel={(item) => item.email}
  virtualizer={{
    scrollToIndex: (index) => {
      const number: number = index
      void number
    },
    virtualRender: (props) => (
      <For each={props.entries}>
        {(row) => {
          if (row.type === 'item') {
            const email: string = row.item.email
            void email
          }
          return null
        }}
      </For>
    ),
  }}
  onValueChange={(value) => {
    const number: number | null = value
    void number
  }}
/>
;<MultiSelect<UserItem>
  items={[group]}
  tokenSeparators={[',', '::']}
  createItem={(input) => ({ value: input.length, label: input, email: input })}
  itemRender={({ item }) => item.email}
  filterMethod={(query, item) => item.email.includes(query)}
  getItemLabel={(item) => item.email}
  virtualizer={{
    scrollToIndex: (index) => {
      const number: number = index
      void number
    },
    virtualRender: (props) => (
      <For each={props.entries}>
        {(row) => {
          if (row.type === 'item') {
            const email: string = row.item.email
            void email
          }
          return null
        }}
      </For>
    ),
  }}
  tagRender={(props) => {
    const item: UserItem | undefined = props.item
    const number: number = props.value
    void number
    return item?.email ?? props.label
  }}
  tagOverflowRender={(props) => {
    const count: number = props.count
    const item: UserItem | undefined = props.tags[0]?.item
    const value: number | undefined = props.tags[0]?.value
    void count
    void value
    return item?.email ?? props.tags[0]?.label
  }}
/>
// @ts-expect-error A factory must supply every required consumer field.
;<MultiSelect<UserItem> createItem={(input) => ({ value: input.length, label: input })} />

export type StringItemNormalization = [
  Assert<Equal<SelectT.NormalizedItem<'Apple'>, { value: 'Apple'; label: 'Apple' }>>,
  Assert<Equal<ComboboxT.NormalizedItem<UserItem>, UserItem>>,
]
const stringItems: Array<string> = ['Apple', 'Banana']
;<Select
  items={stringItems}
  onValueChange={(value) => {
    const text: string | null = value
    void text
  }}
  itemRender={({ item }) => item.label}
/>
;<Combobox
  items={stringItems}
  filterMethod={(query, item) => item.value.includes(query)}
  onValueChange={(value) => {
    const text: string | null = value
    void text
  }}
/>
;<Select<string | UserItem>
  items={['Apple', ...items, { type: 'group', label: 'Mixed', children: ['Banana', ...items] }]}
  itemRender={({ item }) => ('email' in item ? item.email : item.label)}
  onValueChange={(value) => {
    const mixed: string | number | null = value
    void mixed
  }}
/>
;<Combobox<'Apple' | 'Banana'>
  items={['Apple', 'Banana']}
  value="Apple"
  onValueChange={(value) => {
    const literal: 'Apple' | 'Banana' | null = value
    void literal
  }}
/>
// @ts-expect-error String items do not accept numeric selection values.
;<Select items={stringItems} value={1} />
// @ts-expect-error Numeric shorthand is not supported.
;<Combobox items={[1, 2]} />
;<MultiSelect
  items={stringItems}
  filterMethod={(query, item) => item.value.includes(query)}
  onValueChange={(values) => {
    const texts: Array<string> = values
    void texts
  }}
/>

;<Select
  items={['Apple', { value: 1, label: 'One', email: 'one@example.com' }]}
  onValueChange={(value) => {
    const mixed: string | number | null = value
    void mixed
  }}
  itemRender={({ item }) => ('email' in item ? item.email : item.label)}
/>
;<Combobox
  items={[{ type: 'group', label: 'Users', children: items }]}
  itemRender={({ item }) => item.email}
/>
const shorthandProps: SelectProps = { items: ['Apple'] }
const groupedShorthand: ComboboxT.Group<string> = {
  type: 'group',
  label: 'Fruit',
  children: ['Apple'],
}
void shorthandProps
void groupedShorthand
