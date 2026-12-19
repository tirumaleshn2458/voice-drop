import React, { useState, useCallback } from "react";
import { Image } from "react-native";
import Video from "react-native-video";
import { useTheme } from "../../customStyles/main";

export const RVideo = ({
  uri = "",
  cover_picture = "",
  paused = true,
  resizeMode = "cover",
  muted = true,
  controls = false,
  onLoad = () => {},
  onError = () => {},
  style = {},
  repeat = false
}) => {
  const theme = useTheme();
  const colors = theme?.themeColors;
  const [videoError, setVideoError] = useState(false);

  const handleError = useCallback(
    (err) => {
      setVideoError(true);
      onError(err);
    },
    [onError]
  );

  const handleLoad = useCallback(
    (data) => {
      onLoad(data);
    },
    [onLoad]
  );

  // If video uri invalid, fallback to cover image
  if (!uri || videoError) {
    return (
      <Image
        source={{ uri: cover_picture }}
        style={[{ width: "100%", height: "100%", backgroundColor: colors?.bgInput || "#000" }, style]}
        resizeMode={resizeMode}
      />
    );
  }

  return (
    <Video
      source={{ uri }}
      style={[{ width: "100%", height: "100%" }, style]}
      paused={paused}
      muted={muted}
      resizeMode={resizeMode}
      controls={controls}
      onLoad={handleLoad}
      onError={handleError}
      poster={cover_picture}      
      repeat={repeat}
      ignoreSilentSwitch="ignore"
      playInBackground={false}
      playWhenInactive={false}
    />
  );
};


//inside feed card
{/* <RVideo
  uri={entry.video_url}
  cover_picture={entry.thumbnail_url}
  paused={true}
  muted={true}
/> */}


//full screen auto player

// <RVideo
//   uri={faceoff.video_url}
//   cover_picture={faceoff.thumbnail}
//   paused={false}
//   muted={false}
//   controls={true}
// />
