import React, { useState, useCallback } from "react";
import { Image, ActivityIndicator, StyleSheet, View } from "react-native";
import { useTheme } from "../../customStyles/main";

export const RImage = ({
  uri = "",
  fallback = "",
  resizeMode = "cover",
  style = {},
  loaderSize = "small",
  loaderColor = "#ffffff",
  onLoad = () => {},
  onError = () => {},
  requirePath = null
}) => {
  const theme = useTheme();
  const colors = theme?.themeColors;
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const handleLoad = useCallback(() => {
    setLoading(false);
    onLoad();
  }, [onLoad]);

  const handleError = useCallback(
    (err) => {
      setLoading(false);
      setFailed(true);
      onError(err);
    },
    [onError]
  );

  const imageSource = requirePath || failed || !uri ? fallback : uri;
  const flatStyle = StyleSheet.flatten(style) || {};
  const radiusStyle = {
    borderRadius: flatStyle.borderRadius,
    borderTopLeftRadius: flatStyle.borderTopLeftRadius,
    borderTopRightRadius: flatStyle.borderTopRightRadius,
    borderBottomLeftRadius: flatStyle.borderBottomLeftRadius,
    borderBottomRightRadius: flatStyle.borderBottomRightRadius,
    borderTopStartRadius: flatStyle.borderTopStartRadius,
    borderTopEndRadius: flatStyle.borderTopEndRadius,
    borderBottomStartRadius: flatStyle.borderBottomStartRadius,
    borderBottomEndRadius: flatStyle.borderBottomEndRadius,
  };
  const hasRadius = Object.values(radiusStyle).some((value) => value !== undefined && value !== null);

  return (
    <View
      style={[
        { width: "100%", height: "100%", backgroundColor: colors?.bgInput || "#000" },
        style,
        hasRadius && { overflow: "hidden" },
      ]}
    >
      {loading && (
        <View
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            alignItems: "center",
            justifyContent: "center",
            zIndex: 10,
          }}
        >
          <ActivityIndicator size={loaderSize} color={loaderColor} />
        </View>
      )}

      <Image
        source={requirePath?requirePath:{ uri: imageSource }}
        style={[{ width: "100%", height: "100%" }, hasRadius && radiusStyle]}
        resizeMode={resizeMode}
        onLoad={handleLoad}
        onError={handleError}
      />
    </View>
  );
};
