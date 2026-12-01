/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// All sounds permanently muted as requested by user
export const playSound = (
  _type: 'startup' | 'click' | 'notify' | 'minimize' | 'error',
  _enabled: boolean = false
): void => {
  // Silent - all sounds disabled
};
