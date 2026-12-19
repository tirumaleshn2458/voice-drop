import React from "react";
import Svg, { Path } from "react-native-svg";
import { DEFAULT_ICON_COLOR, DEFAULT_ICON_SIZE } from "./constants";

const IconBase = ({ size = DEFAULT_ICON_SIZE, viewBox = "0 0 24 24", children }) => (
  <Svg width={size} height={size} fill="none" viewBox={viewBox}>
    {children}
  </Svg>
);

const LockSquareIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <IconBase size={size}>
    <Path d="M6 10V8C6 4.69 7 2 12 2C17 2 18 4.69 18 8V10" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M12 18.5C13.3807 18.5 14.5 17.3807 14.5 16C14.5 14.6193 13.3807 13.5 12 13.5C10.6193 13.5 9.5 14.6193 9.5 16C9.5 17.3807 10.6193 18.5 12 18.5Z" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M17 22H7C3 22 2 21 2 17V15C2 11 3 10 7 10H17C21 10 22 11 22 15V17C22 21 21 22 17 22Z" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
  </IconBase>
);

const UserCircleIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <IconBase size={size}>
    <Path d="M12.12 12.78C12.05 12.77 11.96 12.77 11.88 12.78C10.12 12.72 8.71997 11.28 8.71997 9.50998C8.71997 7.69998 10.18 6.22998 12 6.22998C13.81 6.22998 15.28 7.69998 15.28 9.50998C15.27 11.28 13.88 12.72 12.12 12.78Z" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M18.74 19.3801C16.96 21.0101 14.6 22.0001 12 22.0001C9.40001 22.0001 7.04001 21.0101 5.26001 19.3801C5.36001 18.4401 5.96001 17.5201 7.03001 16.8001C9.77001 14.9801 14.25 14.9801 16.97 16.8001C18.04 17.5201 18.64 18.4401 18.74 19.3801Z" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M12 22C17.5228 22 22 17.5228 22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22Z" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
  </IconBase>
);

const SearchIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <IconBase size={size}>
    <Path d="M11.5 21C16.7467 21 21 16.7467 21 11.5C21 6.25329 16.7467 2 11.5 2C6.25329 2 2 6.25329 2 11.5C2 16.7467 6.25329 21 11.5 21Z" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M22 22L20 20" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
  </IconBase>
);

const UserOutlineIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <IconBase size={size}>
    <Path d="M12.1601 10.87C12.0601 10.86 11.9401 10.86 11.8301 10.87C9.45006 10.79 7.56006 8.84 7.56006 6.44C7.56006 3.99 9.54006 2 12.0001 2C14.4501 2 16.4401 3.99 16.4401 6.44C16.4301 8.84 14.5401 10.79 12.1601 10.87Z" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M7.15997 14.56C4.73997 16.18 4.73997 18.82 7.15997 20.43C9.90997 22.27 14.42 22.27 17.17 20.43C19.59 18.81 19.59 16.17 17.17 14.56C14.43 12.73 9.91997 12.73 7.15997 14.56Z" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
  </IconBase>
);

const ShieldCheckIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <IconBase size={size}>
    <Path d="M10.49 2.23006L5.50003 4.11006C4.35003 4.54006 3.41003 5.90006 3.41003 7.12006V14.5501C3.41003 15.7301 4.19003 17.2801 5.14003 17.9901L9.44003 21.2001C10.85 22.2601 13.17 22.2601 14.58 21.2001L18.88 17.9901C19.83 17.2801 20.61 15.7301 20.61 14.5501V7.12006C20.61 5.89006 19.67 4.53006 18.52 4.10006L13.53 2.23006C12.68 1.92006 11.32 1.92006 10.49 2.23006Z" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M9.05005 11.8701L10.66 13.4801L14.96 9.18005" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
  </IconBase>
);

const BellIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <IconBase size={size}>
    <Path d="M12.02 2.90991C8.70997 2.90991 6.01997 5.59991 6.01997 8.90991V11.7999C6.01997 12.4099 5.75997 13.3399 5.44997 13.8599L4.29997 15.7699C3.58997 16.9499 4.07997 18.2599 5.37997 18.6999C9.68997 20.1399 14.34 20.1399 18.65 18.6999C19.86 18.2999 20.39 16.8699 19.73 15.7699L18.58 13.8599C18.28 13.3399 18.02 12.4099 18.02 11.7999V8.90991C18.02 5.60991 15.32 2.90991 12.02 2.90991Z" stroke={color} strokeWidth={1.5} strokeLinecap="round" />
    <Path d="M13.87 3.19994C13.56 3.10994 13.24 3.03994 12.91 2.99994C11.95 2.87994 11.03 2.94994 10.17 3.19994C10.46 2.45994 11.18 1.93994 12.02 1.93994C12.86 1.93994 13.58 2.45994 13.87 3.19994Z" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M15.02 19.0601C15.02 20.7101 13.67 22.0601 12.02 22.0601C11.2 22.0601 10.44 21.7201 9.90002 21.1801C9.36002 20.6401 9.02002 19.8801 9.02002 19.0601" stroke={color} strokeWidth={1.5} />
  </IconBase>
);

const PinIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <IconBase size={size}>
    <Path d="M12 13.4299C13.7231 13.4299 15.12 12.0331 15.12 10.3099C15.12 8.58681 13.7231 7.18994 12 7.18994C10.2769 7.18994 8.88 8.58681 8.88 10.3099C8.88 12.0331 10.2769 13.4299 12 13.4299Z" stroke={color} strokeWidth={1.5} />
    <Path d="M3.62001 8.49C5.59001 -0.169998 18.42 -0.159997 20.38 8.5C21.53 13.58 18.37 17.88 15.6 20.54C13.59 22.48 10.41 22.48 8.39001 20.54C5.63001 17.88 2.47001 13.57 3.62001 8.49Z" stroke={color} strokeWidth={1.5} />
  </IconBase>
);

const EditPenIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <IconBase size={size}>
    <Path d="M21.81 3.94012C20.27 7.78012 16.41 13.0001 13.18 15.5901L11.21 17.1701C10.96 17.3501 10.71 17.5101 10.43 17.6201C10.43 17.4401 10.42 17.2401 10.39 17.0501C10.28 16.2101 9.9 15.4301 9.23 14.7601C8.55 14.0801 7.72 13.6801 6.87 13.5701C6.67 13.5601 6.47 13.5401 6.27 13.5601C6.38 13.2501 6.55 12.9601 6.76 12.7201L8.32 10.7501C10.9 7.52012 16.14 3.64012 19.97 2.11012C20.56 1.89012 21.13 2.05012 21.49 2.42012C21.87 2.79012 22.05 3.36012 21.81 3.94012Z" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M10.43 17.6201C10.43 18.7201 10.01 19.77 9.22 20.57C8.61 21.18 7.78 21.6001 6.79 21.7301L4.33 22.0001C2.99 22.1501 1.84 21.01 2 19.65L2.27 17.1901C2.51 15.0001 4.34 13.6001 6.28 13.5601C6.48 13.5501 6.69 13.56 6.88 13.57C7.73 13.68 8.56 14.0701 9.24 14.7601C9.91 15.4301 10.29 16.21 10.4 17.05C10.41 17.24 10.43 17.4301 10.43 17.6201Z" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M14.24 14.47C14.24 11.86 12.12 9.73999 9.50999 9.73999" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
  </IconBase>
);

const CloudIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <IconBase size={size}>
    <Path d="M7.27004 13.01C6.74004 12.74 6.15004 12.6 5.55004 12.6C0.870039 12.93 0.870039 19.74 5.55004 20.07H16.64C17.99 20.08 19.29 19.58 20.28 18.67C23.57 15.8 21.81 10.03 17.48 9.48C15.92 0.110001 2.39004 3.67 5.60004 12.6" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M15.8501 9.92001C16.3701 9.66001 16.9401 9.52001 17.5201 9.51001" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
  </IconBase>
);

const HeadsetIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <IconBase size={size}>
    <Path d="M6.27 11.05V15.86C6.27 18.99 8.87 21.59 12 21.59C15.13 21.59 17.73 18.99 17.73 15.86V11.05C17.73 7.92 15.13 5.32 12 5.32C8.87 5.32 6.27 7.92 6.27 11.05Z" stroke={color} strokeWidth={1.5} />
    <Path d="M17.73 9.14H19.64A2.86 2.86 0 0 1 22.5 12V13.91A2.86 2.86 0 0 1 19.64 16.77H17.73" stroke={color} strokeWidth={1.5} strokeLinecap="round" />
    <Path d="M1.5 9.14H3.41A2.86 2.86 0 0 1 6.27 12V13.91A2.86 2.86 0 0 1 3.41 16.77H1.5" stroke={color} strokeWidth={1.5} strokeLinecap="round" />
    <Path d="M4.36 9.14A7.64 7.64 0 0 1 12 1.5A7.64 7.64 0 0 1 19.64 9.14" stroke={color} strokeWidth={1.5} strokeLinecap="round" />
    <Path d="M19.64 16.77V17.77A4.78 4.78 0 0 1 14.86 22.54" stroke={color} strokeWidth={1.5} strokeLinecap="round" />
  </IconBase>
);

const LegacyListensIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <IconBase size={size}>
    <Path
      d="M2.74982 18.6508C2.33982 18.6508 1.99982 18.3108 1.99982 17.9008V12.2008C1.94982 9.49078 2.95982 6.93078 4.83982 5.01078C6.71982 3.10078 9.23982 2.05078 11.9498 2.05078C17.4898 2.05078 21.9998 6.56078 21.9998 12.1008V17.8008C21.9998 18.2108 21.6598 18.5508 21.2498 18.5508C20.8398 18.5508 20.4998 18.2108 20.4998 17.8008V12.1008C20.4998 7.39078 16.6698 3.55078 11.9498 3.55078C9.63982 3.55078 7.49982 4.44078 5.90982 6.06078C4.30982 7.69078 3.45982 9.86078 3.49982 12.1808V17.8908C3.49982 18.3108 3.16982 18.6508 2.74982 18.6508Z"
      fill={color}
    />
    <Path
      d="M5.94 12.4492H5.81C3.71 12.4492 2 14.1592 2 16.2592V18.1392C2 20.2392 3.71 21.9492 5.81 21.9492H5.94C8.04 21.9492 9.75 20.2392 9.75 18.1392V16.2592C9.75 14.1592 8.04 12.4492 5.94 12.4492Z"
      fill={color}
    />
    <Path
      d="M18.19 12.4492H18.06C15.96 12.4492 14.25 14.1592 14.25 16.2592V18.1392C14.25 20.2392 15.96 21.9492 18.06 21.9492H18.19C20.29 21.9492 22 20.2392 22 18.1392V16.2592C22 14.1592 20.29 12.4492 18.19 12.4492Z"
      fill={color}
    />
  </IconBase>
);

const InfoCircleIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <IconBase size={size}>
    <Path d="M12 22C17.5 22 22 17.5 22 12C22 6.5 17.5 2 12 2C6.5 2 2 6.5 2 12C2 17.5 6.5 22 12 22Z" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M12 8V13" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M11.9945 16H12.0035" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
  </IconBase>
);

const LogoutIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <IconBase size={size}>
    <Path d="M17.4399 14.62L19.9999 12.06L17.4399 9.5" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M9.76001 12.0601H19.93" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M11.76 20C7.34001 20 3.76001 17 3.76001 12C3.76001 7 7.34001 4 11.76 4" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
  </IconBase>
);

const MailIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <IconBase size={size}>
    <Path d="M17 20.5H7C4 20.5 2 19 2 15.5V8.5C2 5 4 3.5 7 3.5H17C20 3.5 22 5 22 8.5V15.5C22 19 20 20.5 17 20.5Z" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M17 9L13.87 11.5C12.84 12.32 11.15 12.32 10.12 11.5L7 9" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
  </IconBase>
);

const UserRemoveIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <IconBase size={size}>
    <Path d="M19.5 19H15.5" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M12.15 10.87C12.05 10.86 11.93 10.86 11.82 10.87C9.44005 10.79 7.55005 8.84 7.55005 6.44C7.55005 3.99 9.53005 2 11.99 2C14.44 2 16.43 3.99 16.43 6.44C16.42 8.84 14.53 10.79 12.15 10.87Z" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M11.99 21.8101C10.17 21.8101 8.36004 21.3501 6.98004 20.4301C4.56004 18.8101 4.56004 16.1701 6.98004 14.5601C9.73004 12.7201 14.24 12.7201 16.99 14.5601" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
  </IconBase>
);

const TrashIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <IconBase size={size}>
    <Path d="M21 5.97998C17.67 5.64998 14.32 5.47998 10.98 5.47998C9 5.47998 7.02 5.57998 5.04 5.77998L3 5.97998" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M8.5 4.97L8.72 3.66C8.88 2.71 9 2 10.69 2H13.31C15 2 15.13 2.75 15.28 3.67L15.5 4.97" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M18.85 9.14001L18.2 19.21C18.09 20.78 18 22 15.21 22H8.79002C6.00002 22 5.91002 20.78 5.80002 19.21L5.15002 9.14001" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M10.33 16.5H13.66" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M9.5 12.5H14.5" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
  </IconBase>
);

const VolumeOffIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <IconBase size={size} viewBox="0 0 22 22">
    <Path d="M14 7.36979V6.40979C14 3.42979 11.93 2.28979 9.41 3.86979L6.49 5.69979C6.17 5.88979 5.8 5.99979 5.43 5.99979H4C2 5.99979 1 6.99979 1 8.99979V12.9998C1 14.9998 2 15.9998 4 15.9998H6" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M9.41016 18.1302C11.9302 19.7102 14.0002 18.5602 14.0002 15.5902V11.9502" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M17.81 8.41992C18.71 10.5699 18.44 13.0799 17 14.9999" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M20.1501 6.7998C21.6201 10.2898 21.1801 14.3698 18.8301 17.4998" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M21 1L1 21" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
  </IconBase>
);

const SunIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <IconBase size={size}>
    <Path d="M12 18.5C15.5899 18.5 18.5 15.5899 18.5 12C18.5 8.41015 15.5899 5.5 12 5.5C8.41015 5.5 5.5 8.41015 5.5 12C5.5 15.5899 8.41015 18.5 12 18.5Z" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M19.14 19.14L19.01 19.01M19.01 4.99L19.14 4.86L19.01 4.99ZM4.86 19.14L4.99 19.01L4.86 19.14ZM12 2.08V2V2.08ZM12 22V21.92V22ZM2.08 12H2H2.08ZM22 12H21.92H22ZM4.99 4.99L4.86 4.86L4.99 4.99Z" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
  </IconBase>
);

const MoonIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <IconBase size={size}>
    <Path d="M2.03009 12.42C2.39009 17.57 6.76009 21.76 11.9901 21.99C15.6801 22.15 18.9801 20.43 20.9601 17.72C21.7801 16.61 21.3401 15.87 19.9701 16.12C19.3001 16.24 18.6101 16.29 17.8901 16.26C13.0001 16.06 9.00009 11.97 8.98009 7.13996C8.97009 5.83996 9.24009 4.60996 9.73009 3.48996C10.2701 2.24996 9.62009 1.65996 8.37009 2.18996C4.41009 3.85996 1.70009 7.84996 2.03009 12.42Z" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
  </IconBase>
);

const DeviceMobileIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <IconBase size={size} viewBox="-2 0 22 22">
    <Path d="M17 6V16C17 20 16 21 12 21H6C2 21 1 20 1 16V6C1 2 2 1 6 1H12C16 1 17 2 17 6Z" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M11 4.5H7" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M8.99995 18.1C9.85599 18.1 10.55 17.406 10.55 16.55C10.55 15.694 9.85599 15 8.99995 15C8.14391 15 7.44995 15.694 7.44995 16.55C7.44995 17.406 8.14391 18.1 8.99995 18.1Z" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
  </IconBase>
);

const ChevronRightIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <IconBase size={size}>
    <Path d="M8.91003 19.9201L15.43 13.4001C16.2 12.6301 16.2 11.3701 15.43 10.6001L8.91003 4.08008" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
  </IconBase>
);

const ChevronLeftIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <IconBase size={size}>
    <Path d="M15.09 19.9201L8.57 13.4001C7.8 12.6301 7.8 11.3701 8.57 10.6001L15.09 4.08008" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
  </IconBase>
);

const DocumentIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <IconBase size={size}>
    <Path d="M22 10V15C22 20 20 22 15 22H9C4 22 2 20 2 15V9C2 4 4 2 9 2H14" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M22 10H18C15 10 14 9 14 6V2L22 10Z" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M7 13H13" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M7 17H11" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
  </IconBase>
);

const BugIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <IconBase size={size}>
    <Path d="M19 15V11.9375C19 9.76288 17.2371 8 15.0625 8H8.9375C6.76288 8 5 9.76288 5 11.9375V15C5 18.866 8.13401 22 12 22C15.866 22 19 18.866 19 15Z" stroke={color} strokeWidth={1.5} />
    <Path d="M16.5 8.5V7.5C16.5 5.01472 14.4853 3 12 3C9.51472 3 7.5 5.01472 7.5 7.5V8.5" stroke={color} strokeWidth={1.5} />
    <Path d="M19 14H22M5 14H2M14.5 3.5L17 2M9.5 3.5L7 2M20.5 20.0002L18.5 19.2002M20.5 7.9998L18.5 8.7998M3.5 20.0002L5.5 19.2002M3.5 7.9998L5.5 8.7998M12 21.5V15" stroke={color} strokeWidth={1.5} strokeLinecap="round" />
  </IconBase>
);

const ActivityIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <IconBase size={size}>
    <Path d="M3 12h4l3 7 4-14 3 7h4" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
  </IconBase>
);

const UsersIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <IconBase size={size}>
    <Path d="M9.16006 10.87C9.06006 10.86 8.94006 10.86 8.83006 10.87C6.45006 10.79 4.56006 8.84 4.56006 6.44C4.56006 3.99 6.54006 2 9.00006 2C11.4501 2 13.4401 3.99 13.4401 6.44C13.4301 8.84 11.5401 10.79 9.16006 10.87Z" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M16.41 4C18.35 4 19.91 5.57 19.91 7.5C19.91 9.39 18.41 10.93 16.54 11C16.46 10.99 16.37 10.99 16.28 11" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M4.15997 14.56C1.73997 16.18 1.73997 18.82 4.15997 20.43C6.90997 22.27 11.42 22.27 14.17 20.43C16.59 18.81 16.59 16.17 14.17 14.56C11.43 12.73 6.91997 12.73 4.15997 14.56Z" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M18.3401 20C19.0601 19.85 19.7401 19.56 20.3001 19.13C21.8601 17.96 21.8601 16.03 20.3001 14.86C19.7501 14.44 19.0801 14.16 18.3701 14" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
  </IconBase>
);

const WifiIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <IconBase size={size}>
    <Path d="M6 9.96004C9.63 7.15004 14.37 7.15004 18 9.96004" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M7.59998 13.05C10.27 10.99 13.74 10.99 16.41 13.05" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M9.79999 16.1401C11.13 15.1101 12.87 15.1101 14.2 16.1401" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M9 22H15C20 22 22 20 22 15V9C22 4 20 2 15 2H9C4 2 2 4 2 9V15C2 20 4 22 9 22Z" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
  </IconBase>
);

const HourglassIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <IconBase size={size}>
    <Path d="M15.24 2H8.76004C5.00004 2 4.71004 5.38 6.74004 7.22L17.26 16.78C19.29 18.62 19 22 15.24 22H8.76004C5.00004 22 4.71004 18.62 6.74004 16.78L17.26 7.22C19.29 5.38 19 2 15.24 2Z" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
  </IconBase>
);

const BulbIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <IconBase size={size}>
    <Path d="M12 2.5C8.13 2.5 5 5.63 5 9.5C5 12.06 6.37 14.31 8.43 15.53V18.1C8.43 19.15 9.29 20 10.34 20H13.66C14.71 20 15.57 19.15 15.57 18.1V15.53C17.63 14.31 19 12.06 19 9.5C19 5.63 15.87 2.5 12 2.5Z" stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M9.9 22H14.1" stroke={color} strokeWidth={1.7} strokeLinecap="round" />
    <Path d="M12 1V2.2M5.4 4.4L6.2 5.2M18.6 4.4L17.8 5.2" stroke={color} strokeWidth={1.7} strokeLinecap="round" />
  </IconBase>
);

export const SettingsPackIcons = {
  "lock-square": LockSquareIcon,
  "user-circle": UserCircleIcon,
  search: SearchIcon,
  "user-outline": UserOutlineIcon,
  "shield-check": ShieldCheckIcon,
  bell: BellIcon,
  pin: PinIcon,
  "edit-pen": EditPenIcon,
  cloud: CloudIcon,
  headset: HeadsetIcon,
  "info-circle": InfoCircleIcon,
  logout: LogoutIcon,
  mail: MailIcon,
  "user-remove": UserRemoveIcon,
  trash: TrashIcon,
  "volume-off": VolumeOffIcon,
  sun: SunIcon,
  moon: MoonIcon,
  "device-mobile": DeviceMobileIcon,
  "chevron-right": ChevronRightIcon,
  "chevron-left": ChevronLeftIcon,
  document: DocumentIcon,
  bug: BugIcon,
  activity: ActivityIcon,
  users: UsersIcon,
  wifi: WifiIcon,
  hourglass: HourglassIcon,
  bulb: BulbIcon,

  // App-wide key replacements
  "nav-back": ChevronLeftIcon,
  location: PinIcon,
  download: CloudIcon,
  send: MailIcon,
  listens: LegacyListensIcon,
  "hour-glass": HourglassIcon,
  edit: EditPenIcon,
  link: DocumentIcon,
  check: ShieldCheckIcon,
  marker: PinIcon
};
