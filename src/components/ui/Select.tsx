'use client';
import { useEffect, useId, useState } from 'react';
import ReactSelect, { type StylesConfig } from 'react-select';

export type Option = { value: string; label: string };

type Props = {
  options: Option[];
  /** Controlled value. Leave undefined and use `defaultValue` for an uncontrolled field inside a <form>. */
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** Matches the <label htmlFor>. */
  id?: string;
  /** Posts the value with the surrounding form. */
  name?: string;
  placeholder?: string;
  invalid?: boolean;
  ariaLabel?: string;
  /** Control height in px. Investor form 50, CMS fields 48, settings rows 44. */
  height?: number;
  width?: number | string;
  /** Type to filter the list. On by default. */
  searchable?: boolean;
};

/** react-select styled with the app's theme tokens (works under form.css and cms.css). */
export function Select({ options, value, defaultValue, onChange, id, name, placeholder = 'Choose…', invalid, ariaLabel, height = 50, width, searchable }: Props) {
  const instanceId = useId();
  const [portal, setPortal] = useState<HTMLElement | null>(null);
  useEffect(() => setPortal(document.body), []);

  const find = (v?: string) => (v === undefined ? undefined : options.find((o) => o.value === v) ?? null);
  const styles: StylesConfig<Option, false> = {
    container: (b) => ({ ...b, width: width ?? '100%', minWidth: 0 }),
    control: (b, s) => ({
      ...b,
      minHeight: height,
      borderRadius: 10,
      borderWidth: 1.5,
      fontSize: height < 48 ? 14 : 15,
      cursor: 'pointer',
      background: s.isFocused ? '#fff' : invalid ? '#FFF7F6' : 'var(--field)',
      borderColor: s.isFocused ? 'var(--accent)' : invalid ? '#F1B9B4' : 'var(--line)',
      boxShadow: s.isFocused ? '0 0 0 4px var(--accent-tint)' : 'none',
      transition: 'border-color .15s, box-shadow .15s',
      '&:hover': { borderColor: s.isFocused ? 'var(--accent)' : '#B8C3D6' },
    }),
    valueContainer: (b) => ({ ...b, padding: '0 6px 0 14px' }),
    singleValue: (b) => ({ ...b, color: 'var(--ink)', margin: 0 }),
    input: (b) => ({ ...b, color: 'var(--ink)', margin: 0, padding: 0 }),
    placeholder: (b) => ({ ...b, color: 'var(--muted)', margin: 0 }),
    indicatorSeparator: () => ({ display: 'none' }),
    dropdownIndicator: (b, s) => ({
      ...b,
      color: s.isFocused ? 'var(--accent)' : 'var(--muted)',
      paddingRight: 12,
      transition: 'transform .15s, color .15s',
      transform: s.selectProps.menuIsOpen ? 'rotate(180deg)' : undefined,
      '&:hover': { color: 'var(--accent)' },
    }),
    menuPortal: (b) => ({ ...b, zIndex: 1000 }),
    menu: (b) => ({
      ...b,
      marginTop: 6,
      borderRadius: 12,
      border: '1.5px solid var(--line)',
      boxShadow: '0 16px 40px -12px rgba(19,26,44,.25)',
      overflow: 'hidden',
      fontFamily: 'var(--font)',
      fontSize: 14.5,
    }),
    menuList: (b) => ({ ...b, padding: 6 }),
    option: (b, s) => ({
      ...b,
      borderRadius: 8,
      padding: '10px 12px',
      cursor: 'pointer',
      fontWeight: s.isSelected ? 700 : 500,
      color: s.isSelected ? '#fff' : 'var(--ink)',
      background: s.isSelected ? 'var(--accent)' : s.isFocused ? 'var(--accent-tint)' : 'transparent',
      '&:active': { background: s.isSelected ? 'var(--accent-deep)' : 'var(--accent-tint)' },
    }),
    noOptionsMessage: (b) => ({ ...b, color: 'var(--muted)' }),
  };

  return (
    <ReactSelect<Option, false>
      instanceId={instanceId}
      inputId={id}
      name={name}
      aria-label={ariaLabel}
      aria-invalid={invalid || undefined}
      options={options}
      value={find(value)}
      defaultValue={find(defaultValue)}
      onChange={(o) => onChange?.(o?.value ?? '')}
      placeholder={placeholder}
      noOptionsMessage={() => 'No matches'}
      isSearchable={searchable ?? true}
      menuPortalTarget={portal}
      menuPlacement="auto"
      classNamePrefix="rs"
      styles={styles}
    />
  );
}
