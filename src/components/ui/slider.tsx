"use client"

import * as React from "react"
import { cn } from "@/lib/utils"

type SliderProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> & {
  value: number[]
  onValueChange?: (value: number[]) => void
}

export function Slider({ value, onValueChange, className, min = 0, max = 100, step = 1, ...props }: SliderProps) {
  const current = value[0] ?? 0

  return (
    <input
      type="range"
      className={cn("h-2 w-full cursor-pointer accent-primary", className)}
      value={current}
      min={min}
      max={max}
      step={step}
      onChange={(e) => onValueChange?.([Number(e.target.value)])}
      {...props}
    />
  )
}
