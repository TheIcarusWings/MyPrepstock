// SPDX-License-Identifier: GPL-3.0-only
export const PATHS: { packageJson: string; gradle: string; xcodeProject: string };
export const MAX_VERSION_CODE: number;
export function parseVersion(version: string): { major: number; minor: number; patch: number };
export function versionCode(version: string): number;
export function tagVersion(tag: string): string | null;
export function checkTag(tag: string, version: string): string[];
export function checkIncreasing(version: string, tags: string[]): string[];
export function setGradleVersion(text: string, version: string): string;
export function readGradleVersion(text: string): { name: string | null; code: number | null };
export function setXcodeVersion(text: string, version: string): string;
export function readXcodeVersions(text: string): { names: string[]; codes: string[] };
export function checkSync(version: string, gradleText: string, xcodeText: string): string[];
