import React from "react";
import { RView } from "./RView";
import { DS } from "../designSystem";

export const RDivider = ({ type = "hairline", color = "strokeMed", width = '100%', opacity = 'l2' }) => {
  // Safely extract border size from DS
  const thickness =
  DS?.BORDERS && DS.BORDERS[type] || 0.5; // fallback 0.5

  return (
    <RView
      bg={color}

      radius={'full'}
      opacity={opacity} h={thickness} w={width} />);


};