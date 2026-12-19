import React from "react";
import { Dimensions } from "react-native";
import { RView } from "../../RView";

const { width } = Dimensions.get("window");

const defaultItemWidth = width - 32;

export const OneColumnSkeleton = ({ itemCount = 6, listConfig = {} }) => {
  const spacing = listConfig?.spacing ?? 12;
  const contentContainerStyle = listConfig?.contentContainerStyle;
  const itemHeight = listConfig?.skeletonItemHeight ?? 56;
  const itemWidth = listConfig?.skeletonItemWidth ?? defaultItemWidth;

  return (
    <RView style={[contentContainerStyle]} p={16} gap={spacing}>
      {Array.from({ length: itemCount }).map((_, index) =>
      <RView
        key={`one-column-skeleton-${index}`}
        row
        itemsCenter
        gap="sm" w={
        itemWidth} h={itemHeight}>
        
          <RView
          bg="bgContainer" w={
          44} h={44} br={22} />
        
          <RView flex={1} gap={8}>
            <RView
            bg="bgContainer" h={
            12} w={"70%"} br={6} />
          
            <RView
            bg="bgContainer" h={
            10} w={"45%"} br={6} />
          
          </RView>
        </RView>
      )}
    </RView>);

};