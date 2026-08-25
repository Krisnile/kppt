// Type definitions for kppt
// Minimum TypeScript version: 4.5

declare module 'kppt' {
  export interface KpptServerOptions {
    /** 项目根目录 */
    root?: string;
    /** 监听地址，默认 127.0.0.1 */
    host?: string;
    /** 监听端口，默认 8756；0 表示自动分配 */
    port?: number;
    /** 是否自动打开浏览器，默认 true */
    open?: boolean;
  }

  export interface KpptServerInstance {
    server: import('http').Server;
    port: number;
    host: string;
    url: string;
    close(): Promise<void>;
  }

  export interface KpptCheckReport {
    ok: boolean;
    errors: string[];
    warnings: string[];
    notes: string[];
  }

  export interface KpptExportResult {
    dest: string;
    zip: string | null;
    files: number;
  }

  export interface KpptExportOptions {
    /** 导出目录 */
    out?: string;
    /** 是否生成 zip */
    zip?: boolean;
    /** zip 输出路径 */
    zipPath?: string;
  }

  export interface KpptCreateOptions {
    force?: boolean;
  }

  export function startServer(options?: KpptServerOptions): Promise<KpptServerInstance>;
  export function checkProject(root?: string, options?: { verbose?: boolean }): KpptCheckReport;
  export function syncTemplates(root: string): string[];
  export function exportProject(root: string, options?: KpptExportOptions): KpptExportResult;
  export function createProject(targetDir: string, options?: KpptCreateOptions): string;
  export function smoke(options?: { root: string }): Promise<boolean>;

  export interface KpptZipFile {
    name: string;
    data: Buffer | Uint8Array;
  }
  export function createZipFile(zipPath: string, files: KpptZipFile[]): string;
  export function resolveProject(cwd?: string): string;
  export function isKpptProject(dir: string): boolean;

  export const version: string;
}
