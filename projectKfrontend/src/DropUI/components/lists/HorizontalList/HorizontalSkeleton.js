import React from "react";
import { Dimensions } from "react-native";
import { RView } from "../../RView";

const { width } = Dimensions.get("window");

export const HorizontalSkeleton = ({ itemCount = 6, listConfig = {} }) => {
  const spacing = listConfig?.spacing ?? 12;
  const contentContainerStyle = listConfig?.contentContainerStyle;
  const itemWidth = listConfig?.skeletonItemWidth || width * 0.7;
  const itemHeight = listConfig?.skeletonItemHeight || itemWidth * 0.6;

  return (
    <RView style={[contentContainerStyle]} p={spacing}>
      <RView row gap={spacing}>
        {Array.from({ length: itemCount }).map((_, index) =>
        <RView
          key={`horizontal-skeleton-${index}`}
          bg="bgContainer" w={
          itemWidth} h={itemHeight} br={12} />

        )}
      </RView>
    </RView>);

};