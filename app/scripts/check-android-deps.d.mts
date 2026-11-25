// SPDX-License-Identifier: GPL-3.0-only
export const FORBIDDEN_GROUPS: string[];
export const FORBIDDEN_PERMISSIONS: string[];
export const REQUIRED_PERMISSIONS: string[];
export function findForbiddenDependencies(report: string, groups?: string[]): string[];
export function declaredPermissions(xml: string): string[];
export function checkMergedManifest(xml: string): string[];
export function findMergedManifests(androidDir: string): string[];
export function runChecks(androidDir: string, options?: { initScript?: string }): string[];
