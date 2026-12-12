import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export const notFound = (what = "Not found") => new HttpError(404, what);
export const forbidden = (what = "You don't have access to this") => new HttpError(403, what);
export const badRequest = (what: string) => new HttpError(400, what);

type Handler<C> = (req: Request, ctx: C) => Promise<Response>;

/** Wraps a route handler: maps known errors to JSON responses, logs the rest. */
export function withErrors<C>(handler: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    try {
      return await handler(req, ctx);
    } catch (error) {
      if (error instanceof HttpError) return NextResponse.json({ error: error.message }, { status: error.status });
      if (error instanceof ZodError) {
        return NextResponse.json({ error: error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
      }
      console.error(error);
      return NextResponse.json({ error: "Something went wrong" }, { status: 500 });
    }
  };
}

export async function parseBody<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw badRequest("Invalid JSON");
  }
  return schema.parse(body);
}

/** Like `parseBody`, for an uploaded form. The size is checked from the header, so an oversized body is never read into memory. */
export async function parseForm<T>(req: Request, schema: ZodType<T>, limit: { bytes: number; message: string }): Promise<T> {
  const length = req.headers.get("content-length");
  if (length === null) throw new HttpError(411, "Content-Length is required");
  if (Number(length) > limit.bytes) throw new HttpError(413, limit.message);
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw badRequest("Invalid form data");
  }
  return schema.parse(Object.fromEntries(form));
}

export const ok = <T>(data: T, status = 200) => NextResponse.json(data, { status });
