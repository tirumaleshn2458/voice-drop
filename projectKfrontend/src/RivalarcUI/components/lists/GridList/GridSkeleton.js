import React from "react";
import { Dimensions } from "react-native";
import { RView } from "../../RView";

const { width } = Dimensions.get("window");

export const GridSkeleton = ({ itemCount = 9, listConfig = {} }) => {
  const columns = listConfig?.columns || listConfig?.numColumns || 2;
  const spacing = listConfig?.spacing ?? 8;
  const contentContainerStyle = listConfig?.contentContainerStyle;
  const tileWidth =
  listConfig?.skeletonItemWidth || (width - spacing * (columns + 1)) / columns;
  const tileHeight = listConfig?.skeletonItemHeight || tileWidth;

  return (
    <RView style={[contentContainerStyle]} p={spacing} gap={spacing}>
      <RView row wrap gap={spacing}>
        {Array.from({ length: itemCount }).map((_, index) =>
        <RView
          key={`grid-skeleton-${index}`}
          bg="bgContainer" w={
          tileWidth} h={tileHeight} br={8} />

        )}
      </RView>
    </RView>);

};