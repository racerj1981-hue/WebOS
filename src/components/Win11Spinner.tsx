/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';

interface Win11SpinnerProps {
  size?: number;
  strokeWidth?: number;
  color?: string;
  trackColor?: string;
  className?: string;
}

export const Win11Spinner: React.FC<Win11SpinnerProps> = ({
  size = 44,
  strokeWidth = 3.5,
  color = '#ffffff',
  trackColor = 'transparent',
  className = '',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 48 48"
    fill="none"
    aria-hidden="true"
    className={`win11-spinner-svg ${className}`}
  >
    <circle
      cx="24"
      cy="24"
      r="18"
      stroke={trackColor}
      strokeWidth={strokeWidth}
    />
    <circle
      cx="24"
      cy="24"
      r="18"
      stroke={color}
      strokeWidth={strokeWidth}
      className="win11-spinner-circle"
    />
  </svg>
);
