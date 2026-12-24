function SvgBase({ size = 18, className = '', children }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      {children}
    </svg>
  )
}

export function IconGrid({ size = 16, className }) {
  return (
    <SvgBase size={size} className={className}>
      <rect x="3" y="3" width="5.5" height="5.5" rx="1.2" />
      <rect x="11.5" y="3" width="5.5" height="5.5" rx="1.2" />
      <rect x="3" y="11.5" width="5.5" height="5.5" rx="1.2" />
      <rect x="11.5" y="11.5" width="5.5" height="5.5" rx="1.2" />
    </SvgBase>
  )
}

export function IconList({ size = 16, className }) {
  return (
    <SvgBase size={size} className={className}>
      <path d="M7 5H17M7 10H17M7 15H17" />
      <circle cx="3.5" cy="5" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="3.5" cy="10" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="3.5" cy="15" r="0.9" fill="currentColor" stroke="none" />
    </SvgBase>
  )
}

export function IconFlag({ size = 17, className }) {
  return (
    <SvgBase size={size} className={className}>
      <path d="M4.5 17V3.5" />
      <path d="M4.5 4H14.5L12.5 7.5L14.5 11H4.5" />
    </SvgBase>
  )
}

export function IconClock({ size = 17, className }) {
  return (
    <SvgBase size={size} className={className}>
      <circle cx="10" cy="10" r="7" />
      <path d="M10 6V10L12.8 11.7" />
    </SvgBase>
  )
}

export function IconFolder({ size = 17, className }) {
  return (
    <SvgBase size={size} className={className}>
      <path d="M2.5 6C2.5 4.9 3.4 4 4.5 4H7.7L9.4 6H15.5C16.6 6 17.5 6.9 17.5 8V14.5C17.5 15.6 16.6 16.5 15.5 16.5H4.5C3.4 16.5 2.5 15.6 2.5 14.5V6Z" />
    </SvgBase>
  )
}

export function IconSettings({ size = 17, className }) {
  return (
    <SvgBase size={size} className={className}>
      <circle cx="10" cy="10" r="2.6" />
      <path d="M10 2.6V4.3M10 15.7V17.4M17.4 10H15.7M4.3 10H2.6M15.2 4.8L14 6M6 14L4.8 15.2M15.2 15.2L14 14M6 6L4.8 4.8" />
    </SvgBase>
  )
}

export function IconSun({ size = 16, className }) {
  return (
    <SvgBase size={size} className={className}>
      <circle cx="10" cy="10" r="3.4" />
      <path d="M10 2.5V4.2M10 15.8V17.5M17.5 10H15.8M4.2 10H2.5M15.3 4.7L14.1 5.9M5.9 14.1L4.7 15.3M15.3 15.3L14.1 14.1M5.9 5.9L4.7 4.7" />
    </SvgBase>
  )
}

export function IconMoon({ size = 16, className }) {
  return (
    <SvgBase size={size} className={className}>
      <path d="M15.9 11.7A6.5 6.5 0 0 1 8.3 4.1 6.6 6.6 0 1 0 15.9 11.7Z" />
    </SvgBase>
  )
}

export function IconSearch({ size = 16, className }) {
  return (
    <SvgBase size={size} className={className}>
      <circle cx="9" cy="9" r="5.5" />
      <path d="M13.2 13.2L17 17" />
    </SvgBase>
  )
}

export function IconPlus({ size = 16, className }) {
  return (
    <SvgBase size={size} className={className}>
      <path d="M10 4V16M4 10H16" />
    </SvgBase>
  )
}

export function IconRefresh({ size = 16, className }) {
  return (
    <SvgBase size={size} className={className}>
      <path d="M16.5 10A6.5 6.5 0 1 1 14.6 5.4" />
      <path d="M16.5 3.5V6.5H13.5" />
    </SvgBase>
  )
}

export function IconLogOut({ size = 16, className }) {
  return (
    <SvgBase size={size} className={className}>
      <path d="M7.5 3H4.8C3.8 3 3 3.8 3 4.8V15.2C3 16.2 3.8 17 4.8 17H7.5" />
      <path d="M12.5 13.5L16.5 10L12.5 6.5" />
      <path d="M16 10H7.5" />
    </SvgBase>
  )
}

export function IconArrowLeft({ size = 16, className }) {
  return (
    <SvgBase size={size} className={className}>
      <path d="M12.5 4L6.5 10L12.5 16" />
    </SvgBase>
  )
}

export function IconAlert({ size = 16, className }) {
  return (
    <SvgBase size={size} className={className}>
      <circle cx="10" cy="10" r="7" />
      <path d="M10 6.8V10.4" />
      <circle cx="10" cy="13.4" r="0.7" fill="currentColor" stroke="none" />
    </SvgBase>
  )
}

export function IconCheck({ size = 16, className }) {
  return (
    <SvgBase size={size} className={className}>
      <circle cx="10" cy="10" r="7" />
      <path d="M7 10.2L9.1 12.3L13.2 7.9" />
    </SvgBase>
  )
}

export function IconCalendar({ size = 15, className }) {
  return (
    <SvgBase size={size} className={className}>
      <rect x="3" y="4.5" width="14" height="12.5" rx="2" />
      <path d="M6.5 2.5V5.5M13.5 2.5V5.5M3 8.5H17" />
    </SvgBase>
  )
}

export function IconBriefcase({ size = 18, className }) {
  return (
    <SvgBase size={size} className={className}>
      <rect x="2.5" y="6" width="15" height="10.5" rx="2" />
      <path d="M7 6V4.5C7 3.7 7.7 3 8.5 3H11.5C12.3 3 13 3.7 13 4.5V6" />
      <path d="M2.5 10.2H17.5" />
    </SvgBase>
  )
}

export function IconLayers({ size = 18, className }) {
  return (
    <SvgBase size={size} className={className}>
      <path d="M10 3L17 6.8L10 10.6L3 6.8L10 3Z" />
      <path d="M3 10.5L10 14.3L17 10.5" />
      <path d="M3 13.8L10 17.4L17 13.8" />
    </SvgBase>
  )
}

export function IconFileText({ size = 18, className }) {
  return (
    <SvgBase size={size} className={className}>
      <path d="M5 2.8H12L15.5 6.3V16C15.5 16.9 14.8 17.5 13.9 17.5H5C4.1 17.5 3.5 16.9 3.5 16V4.3C3.5 3.4 4.1 2.8 5 2.8Z" />
      <path d="M12 2.8V6.3H15.5" />
      <path d="M6.8 10H12.2M6.8 13.2H10.5" />
    </SvgBase>
  )
}

export function IconMenu({ size = 20, className }) {
  return (
    <SvgBase size={size} className={className}>
      <path d="M3.5 5.5H16.5M3.5 10H16.5M3.5 14.5H16.5" />
    </SvgBase>
  )
}

export function IconX({ size = 16, className }) {
  return (
    <SvgBase size={size} className={className}>
      <path d="M5 5L15 15M15 5L5 15" />
    </SvgBase>
  )
}

export function IconShield({ size = 14, className }) {
  return (
    <SvgBase size={size} className={className}>
      <path d="M10 2.6L16 5V9.8C16 13.4 13.4 16.2 10 17.4C6.6 16.2 4 13.4 4 9.8V5L10 2.6Z" />
      <path d="M7.5 10L9.2 11.7L12.7 8.1" />
    </SvgBase>
  )
}

export function IconEdit({ size = 15, className }) {
  return (
    <SvgBase size={size} className={className}>
      <path d="M13.5 3.5L16.5 6.5L7.5 15.5H4.5V12.5L13.5 3.5Z" />
      <path d="M11.5 5.5L14.5 8.5" />
    </SvgBase>
  )
}

export function IconTrash({ size = 15, className }) {
  return (
    <SvgBase size={size} className={className}>
      <path d="M3.5 5.5H16.5" />
      <path d="M7.5 5.5V3.8C7.5 3.3 7.9 2.9 8.4 2.9H11.6C12.1 2.9 12.5 3.3 12.5 3.8V5.5" />
      <path d="M5.5 5.5L6.2 16.2C6.2 16.8 6.7 17.2 7.3 17.2H12.7C13.3 17.2 13.8 16.8 13.8 16.2L14.5 5.5" />
    </SvgBase>
  )
}

export function IconPanelLeft({ size = 16, className }) {
  return (
    <SvgBase size={size} className={className}>
      <rect x="2.5" y="3.5" width="15" height="13" rx="2" />
      <path d="M7.5 3.5V16.5" />
    </SvgBase>
  )
}

export function IconPanelRight({ size = 16, className }) {
  return (
    <SvgBase size={size} className={className}>
      <rect x="2.5" y="3.5" width="15" height="13" rx="2" />
      <path d="M12.5 3.5V16.5" />
    </SvgBase>
  )
}

export function IconChevronDown({ size = 15, className }) {
  return (
    <SvgBase size={size} className={className}>
      <path d="M5 7.5L10 12.5L15 7.5" />
    </SvgBase>
  )
}

export function IconSend({ size = 16, className }) {
  return (
    <SvgBase size={size} className={className}>
      <path d="M17.2 2.8L9.1 10.9" />
      <path d="M17.2 2.8L11.7 17.2L9.1 10.9L2.8 8.3L17.2 2.8Z" />
    </SvgBase>
  )
}

export function IconUserCheck({ size = 16, className }) {
  return (
    <SvgBase size={size} className={className}>
      <circle cx="8" cy="6.8" r="3.2" />
      <path d="M2.6 16.5C2.6 13.7 5 11.7 8 11.7C9.6 11.7 11 12.2 12 13.1" />
      <path d="M12.5 14.2L14.3 16L17.6 12.4" />
    </SvgBase>
  )
}

export function IconExternalLink({ size = 14, className }) {
  return (
    <SvgBase size={size} className={className}>
      <path d="M11 3.5H16.5V9" />
      <path d="M16.5 3.5L9.5 10.5" />
      <path d="M14.5 11.8V15C14.5 15.8 13.8 16.5 13 16.5H5C4.2 16.5 3.5 15.8 3.5 15V7C3.5 6.2 4.2 5.5 5 5.5H8.2" />
    </SvgBase>
  )
}

export function IconBell({ size = 17, className }) {
  return (
    <SvgBase size={size} className={className}>
      <path d="M15 7.5A5 5 0 0 0 5 7.5C5 11.6 3.2 13.2 3.2 13.2H16.8S15 11.6 15 7.5Z" />
      <path d="M8.4 16A1.8 1.8 0 0 0 11.6 16" />
    </SvgBase>
  )
}

export function IconChevronLeft({ size = 15, className }) {
  return (
    <SvgBase size={size} className={className}>
      <path d="M12.2 4.8L7 10L12.2 15.2" />
    </SvgBase>
  )
}

export function IconChevronRight({ size = 15, className }) {
  return (
    <SvgBase size={size} className={className}>
      <path d="M7.8 4.8L13 10L7.8 15.2" />
    </SvgBase>
  )
}

export function IconTag({ size = 15, className }) {
  return (
    <SvgBase size={size} className={className}>
      <path d="M3 10.6V4.2C3 3.5 3.5 3 4.2 3H10.6L17 9.4L10.6 15.8L3 10.6Z" />
      <circle cx="6.8" cy="6.8" r="1" fill="currentColor" stroke="none" />
    </SvgBase>
  )
}

export function IconDollarSign({ size = 15, className }) {
  return (
    <SvgBase size={size} className={className}>
      <path d="M10 2.8V17.2" />
      <path d="M13.5 6.2C13.5 4.8 12 4 10 4C8 4 6.5 4.9 6.5 6.3C6.5 7.8 8 8.6 10 9C12 9.4 13.5 10.2 13.5 11.8C13.5 13.4 12 14.4 10 14.4C8 14.4 6.5 13.5 6.5 12" />
    </SvgBase>
  )
}

export function IconUsers({ size = 15, className }) {
  return (
    <SvgBase size={size} className={className}>
      <circle cx="7.8" cy="7.2" r="2.8" />
      <path d="M2.8 16C2.8 13.5 5 11.8 7.8 11.8C10.6 11.8 12.8 13.5 12.8 16" />
      <path d="M13.2 4.8A2.6 2.6 0 0 1 13.2 9.6" />
      <path d="M14.4 12.1C16 12.6 17.2 14 17.2 15.8" />
    </SvgBase>
  )
}

export function IconPaperclip({ size = 14, className }) {
  return (
    <SvgBase size={size} className={className}>
      <path d="M15.8 9.2L9.2 15.8A3.5 3.5 0 0 1 4.2 10.8L11.2 3.8A2.3 2.3 0 0 1 14.5 7.1L7.5 14.1A1.1 1.1 0 0 1 5.9 12.5L12.3 6.1" />
    </SvgBase>
  )
}

export function ProjectIcon({ icon, size = 18, className }) {
  if (icon === 'briefcase') return <IconBriefcase size={size} className={className} />
  if (icon === 'layers') return <IconLayers size={size} className={className} />
  if (icon === 'clock') return <IconClock size={size} className={className} />
  if (icon === 'file') return <IconFileText size={size} className={className} />
  if (icon === 'check') return <IconCheck size={size} className={className} />
  return <IconGrid size={size} className={className} />
}
