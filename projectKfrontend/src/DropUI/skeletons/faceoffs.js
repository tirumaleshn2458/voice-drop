import React, { memo } from "react";
import { RView } from "../components/RView";
import {
  FaceoffPostCardSkeletonList } from
"../features/faceoffs/faceoffPostCard/FaceoffPostCardSkeleton";
import { SkeletonBlock, SkeletonCircle, SkeletonRow, SkeletonText } from "./primitives";

const ReelFaceoffSkeletonItem = memo(({ itemHeight = 560 }) => {
  const safeHeight = Math.max(Number(itemHeight) || 0, 280);

  return (
    <RView w={"100%"} h={safeHeight}>
      <SkeletonBlock width="100%" height={safeHeight} radius={0} animated={false} />

      <RView
        row
        itemsCenter
        between position={

        "absolute"} top={
        18} left={
        14} right={
        14}>

        
        <SkeletonBlock width={32} height={32} radius={16} animated={false} />
        <SkeletonBlock width={78} height={30} radius={15} animated={false} />
      </RView>

      <RView
        gap="sm" position={

        "absolute"} bottom={
        22} left={
        14} right={
        14}>

        
        <SkeletonText width="52%" height={18} animated={false} />
        <SkeletonText width="36%" height={14} animated={false} />
        <SkeletonRow gap="sm">
          <SkeletonCircle size={28} animated={false} />
          <SkeletonCircle size={28} animated={false} />
          <SkeletonCircle size={28} animated={false} />
        </SkeletonRow>
      </RView>
    </RView>);

});

export const FaceoffSkeleton = ({ itemCount = 1, listConfig = {} }) => {
  const skeletonItemHeight = Number(listConfig?.skeletonItemHeight) || 0;
  const count = Math.max(Number(itemCount) || 1, 1);
  const isReelVariant = skeletonItemHeight >= 280;

  if (isReelVariant) {
    return (
      <RView style={[listConfig?.contentContainerStyle]} w={"100%"}>
        {Array.from({ length: count }).map((_, index) =>
        <ReelFaceoffSkeletonItem
          key={`reel-faceoff-skeleton-${index}`}
          itemHeight={skeletonItemHeight} />

        )}
      </RView>);

  }

  return (
    <FaceoffPostCardSkeletonList
      itemCount={count}
      style={listConfig?.contentContainerStyle}
      animated={false} />);


};