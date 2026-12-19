import React, { forwardRef } from "react";
import { ActivityIndicator, FlatList, RefreshControl } from "react-native";
import { RView } from "../../RView";
import { HorizontalSkeleton } from "./HorizontalSkeleton";

const renderComponent = (Component) => {
  if (!Component) return null;
  return typeof Component === "function" ? <Component /> : Component;
};

export const HorizontalList = forwardRef(function HorizontalList(
  {
    data = [],
    renderItem,
    keyExtractor,
    isInitialLoading = false,
    isRefreshing = false,
    isFetchingMore = false,
    onRefresh,
    onEndReached,
    ListEmptyComponent,
    ListFooterComponent,
    skeletonComponent,
    listConfig = {},
    enablePullToRefresh = false,
    ...rest
  },
  ref
) {
  const ListComponent = listConfig?.ListComponent || FlatList;
  const SkeletonComponent = skeletonComponent || HorizontalSkeleton;
  const hasData = Array.isArray(data) && data.length > 0;
  const spacing = listConfig?.spacing ?? 12;
  const contentContainerStyle = [
    listConfig?.contentContainerStyle,
    { gap: spacing },
  ];

  if (isInitialLoading) {
    return (
      <SkeletonComponent
        itemCount={listConfig?.skeletonCount}
        listConfig={listConfig}
      />
    );
  }

  if (!hasData) {
    return renderComponent(ListEmptyComponent);
  }

  const defaultFooter = (
    <RView itemsCenter py="sm">
      <ActivityIndicator />
    </RView>
  );

  const footerComponent = isFetchingMore
    ? ListFooterComponent || defaultFooter
    : ListFooterComponent;

  const refreshControl = enablePullToRefresh && onRefresh ? (
    <RefreshControl
      refreshing={!!isRefreshing}
      onRefresh={onRefresh}
      {...listConfig?.refreshControlProps}
    />
  ) : undefined;

  return (
    <ListComponent
      horizontal
      directionalLockEnabled
      alwaysBounceVertical={false}
      showsVerticalScrollIndicator={false}
      data={data}
      renderItem={renderItem}
      keyExtractor={keyExtractor}
      onEndReached={onEndReached}
      contentContainerStyle={contentContainerStyle}
      refreshControl={refreshControl}
      refreshing={!!isRefreshing}
      ListFooterComponent={footerComponent}
      ref={ref}
      {...rest}
    />
  );
});
