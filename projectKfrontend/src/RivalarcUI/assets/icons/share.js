import React from "react";
import Svg, { Path } from "react-native-svg";
import { DEFAULT_ICON_COLOR, DEFAULT_ICON_SIZE } from "./constants";


const DownloadIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <Svg xmlns="http://www.w3.org/2000/svg" height={size} width={size} fill={color} viewBox="0 0 256 256">
    <Path d="M224,144v64a8,8,0,0,1-8,8H40a8,8,0,0,1-8-8V144a8,8,0,0,1,16,0v56H208V144a8,8,0,0,1,16,0Zm-101.66,5.66a8,8,0,0,0,11.32,0l40-40a8,8,0,0,0-11.32-11.32L136,124.69V32a8,8,0,0,0-16,0v92.69L93.66,98.34a8,8,0,0,0-11.32,11.32Z" />
  </Svg>
);

// const StoryIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
//   <Svg xmlns="http://www.w3.org/2000/svg" height={size} width={size} fill={color} viewBox="0 0 256 256">
//     <Path d="M192,48H64A16,16,0,0,0,48,64V192a16,16,0,0,0,16,16H192a16,16,0,0,0,16-16V64A16,16,0,0,0,192,48Zm0,144H64V64H192V192ZM240,56V200a8,8,0,0,1-16,0V56a8,8,0,0,1,16,0ZM32,56V200a8,8,0,0,1-16,0V56a8,8,0,0,1,16,0Z" />
//   </Svg>
// );


const ExternalShareIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <Svg xmlns="http://www.w3.org/2000/svg" height={size} width={size} fill="none" viewBox="0 0 24 24">
    <Path
      d="M20.7914 12.6075C21.0355 12.3982 21.1575 12.2936 21.2023 12.1691C21.2415 12.0598 21.2415 11.9403 21.2023 11.831C21.1575 11.7065 21.0355 11.6019 20.7914 11.3926L12.3206 4.13202C11.9004 3.77182 11.6903 3.59172 11.5124 3.58731C11.3578 3.58348 11.2101 3.6514 11.1124 3.77128C11 3.90921 11 4.18595 11 4.73942V9.03468C8.86532 9.40813 6.91159 10.4898 5.45971 12.1139C3.87682 13.8846 3.00123 16.176 3 18.551V19.163C4.04934 17.8989 5.35951 16.8766 6.84076 16.166C8.1467 15.5395 9.55842 15.1684 11 15.0706V19.2607C11 19.8141 11 20.0909 11.1124 20.2288C11.2101 20.3487 11.3578 20.4166 11.5124 20.4128C11.6903 20.4084 11.9004 20.2283 12.3206 19.8681L20.7914 12.6075Z"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

const LinkIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <Svg xmlns="http://www.w3.org/2000/svg" height={size} width={size} fill={color} viewBox="0 0 256 256">
    <Path d="M165.66,90.34a8,8,0,0,1,0,11.32l-64,64a8,8,0,0,1-11.32-11.32l64-64A8,8,0,0,1,165.66,90.34ZM215.6,40.4a56,56,0,0,0-79.2,0L106.34,70.45a8,8,0,0,0,11.32,11.32l30.06-30a40,40,0,0,1,56.57,56.56l-30.07,30.06a8,8,0,0,0,11.31,11.32L215.6,119.6a56,56,0,0,0,0-79.2ZM138.34,174.22l-30.06,30.06a40,40,0,1,1-56.56-56.57l30.05-30.05a8,8,0,0,0-11.32-11.32L40.4,136.4a56,56,0,0,0,79.2,79.2l30.06-30.07a8,8,0,0,0-11.32-11.31Z" />
  </Svg>
);

const CheckIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <Svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} fill={color} viewBox="0 0 256 256">
    <Path d="M229.66,77.66l-128,128a8,8,0,0,1-11.32,0l-56-56a8,8,0,0,1,11.32-11.32L96,188.69,218.34,66.34a8,8,0,0,1,11.32,11.32Z" />
  </Svg>
)

const QrIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <Svg xmlns="http://www.w3.org/2000/svg" height={size} width={size} fill="none" viewBox="0 0 24 24">
    <Path d="M6.99774 2.99902H3.9987C3.44659 2.99902 2.99902 3.44659 2.99902 3.9987V6.99774C2.99902 7.54984 3.44659 7.99742 3.9987 7.99742H6.99774C7.54984 7.99742 7.99742 7.54984 7.99742 6.99774V3.9987C7.99742 3.44659 7.54984 2.99902 6.99774 2.99902Z" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M19.9938 2.99902H16.9948C16.4427 2.99902 15.9951 3.44659 15.9951 3.9987V6.99774C15.9951 7.54984 16.4427 7.99742 16.9948 7.99742H19.9938C20.5459 7.99742 20.9935 7.54984 20.9935 6.99774V3.9987C20.9935 3.44659 20.5459 2.99902 19.9938 2.99902Z" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M6.99774 15.9948H3.9987C3.44659 15.9948 2.99902 16.4424 2.99902 16.9945V19.9936C2.99902 20.5457 3.44659 20.9932 3.9987 20.9932H6.99774C7.54984 20.9932 7.99742 20.5457 7.99742 19.9936V16.9945C7.99742 16.4424 7.54984 15.9948 6.99774 15.9948Z" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M20.9935 15.9948H17.9945C17.4642 15.9948 16.9557 16.2055 16.5807 16.5804C16.2058 16.9554 15.9951 17.4639 15.9951 17.9942V20.9932" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M20.9932 20.9933V21.0033" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M11.9964 6.99774V9.99678C11.9964 10.527 11.7858 11.0356 11.4108 11.4105C11.0359 11.7855 10.5273 11.9961 9.99708 11.9961H6.99805" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M2.99902 11.9962H3.00902" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M11.9961 2.99902H12.0061" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M11.9961 15.9948V16.0048" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M15.9951 11.9962H16.9951" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M20.9932 11.9962V12.0062" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M11.9961 20.9936V19.9936" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const StoryIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <Svg xmlns="http://www.w3.org/2000/svg" height={size} width={size} fill={color} viewBox="0 0 256 256">
    {/* dashed circle */}
    <Path d="M96.26,37.05A8,8,0,0,1,102,27.29a104.11,104.11,0,0,1,52,0,8,8,0,0,1-2,15.75,8.15,8.15,0,0,1-2-.26,88.09,88.09,0,0,0-44,0A8,8,0,0,1,96.26,37.05ZM53.79,55.14a104.05,104.05,0,0,0-26,45,8,8,0,0,0,15.42,4.27,88,88,0,0,1,22-38.09A8,8,0,0,0,53.79,55.14ZM43.21,151.55a8,8,0,1,0-15.42,4.28,104.12,104.12,0,0,0,26,45,8,8,0,0,0,11.41-11.22A88.14,88.14,0,0,1,43.21,151.55ZM150,213.22a88,88,0,0,1-44,0,8,8,0,1,0-4,15.49,104.11,104.11,0,0,0,52,0,8,8,0,0,0-4-15.49ZM222.65,146a8,8,0,0,0-9.85,5.58,87.91,87.91,0,0,1-22,38.08,8,8,0,1,0,11.42,11.21,104,104,0,0,0,26-45A8,8,0,0,0,222.65,146Zm-9.86-41.54a8,8,0,0,0,15.42-4.28,104,104,0,0,0-26-45,8,8,0,1,0-11.41,11.22A88,88,0,0,1,212.79,104.45Z" />

    {/* small plus */}
    <Path d="M160,132a6,6,0,0,1-6,6H136v18a6,6,0,0,1-12,0V138H106a6,6,0,0,1,0-12h18V108a6,6,0,0,1,12,0v18h18A6,6,0,0,1,160,132Z" />
  </Svg>
);

const SendIcon = ({ size = DEFAULT_ICON_SIZE, color = DEFAULT_ICON_COLOR }) => (
  <Svg xmlns="http://www.w3.org/2000/svg" height={size} width={size} fill={color} viewBox="0 0 256 256">
    <Path d="M231.87,114l-168-95.89A16,16,0,0,0,40.92,37.34L71.55,128,40.92,218.67A16,16,0,0,0,56,240a16.15,16.15,0,0,0,7.93-2.1l167.92-96.05a16,16,0,0,0,.05-27.89ZM56,224a.56.56,0,0,0,0-.12L85.74,136H144a8,8,0,0,0,0-16H85.74L56.06,32.16A.46.46,0,0,0,56,32l168,95.83Z" />
  </Svg>
);

export const ShareIcons = {
    'download': DownloadIcon,
    'story-icon': StoryIcon,
    'external-share': ExternalShareIcon,
    'share': ExternalShareIcon,
    'link': LinkIcon,
    'qr': QrIcon,
    'check': CheckIcon,
    'send': SendIcon
}
