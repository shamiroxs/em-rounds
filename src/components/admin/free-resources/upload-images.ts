import { createClient } from "@/lib/supabase/client";
import { discardUploads } from "@/app/admin/free-resources/image-actions";
import { requestUploadTarget } from "@/app/admin/free-resources/actions";
import { FREE_BUCKET, checkFileMeta } from "@/lib/free-resources";

// Browser side of an image upload. For each file: ask the server for permission,
// upload straight to the private bucket. If anything fails, files already uploaded
// in this batch are removed again.
export async function uploadImageFiles(
  courseId: string,
  subjectId: string | null,
  files: File[],
  onProgress?: (done: number, total: number) => void,
): Promise<{ ok: true; paths: string[] } | { ok: false; error: string }> {
  const supabase = createClient();
  const paths: string[] = [];
  const bail = async (error: string) => {
    if (paths.length > 0) await discardUploads(courseId, paths);
    return { ok: false as const, error };
  };

  for (const [i, file] of files.entries()) {
    const problem = checkFileMeta(file.type, file.size);
    if (problem) return bail(`${file.name}: ${problem}`);
    onProgress?.(i, files.length);
    const target = await requestUploadTarget({ courseId, subjectId, mimeType: file.type, sizeBytes: file.size });
    if (!target.ok) return bail(target.error);
    const { error } = await supabase.storage
      .from(FREE_BUCKET)
      .uploadToSignedUrl(target.data.path, target.data.token, file, { contentType: file.type });
    if (error) return bail(`Uploading ${file.name} failed. Please check your connection and try again.`);
    paths.push(target.data.path);
  }
  onProgress?.(files.length, files.length);
  return { ok: true, paths };
}