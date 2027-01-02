import { zodResolver } from "@hookform/resolvers/zod";
import { act, renderHook } from "@testing-library/react";
import { createSafeActionClient } from "next-safe-action";
import { expect, test, vi } from "vitest";
import { z } from "zod";
import { useHookFormAction } from "../hooks";

test.each(["quantity", "suffix"] as const)("%s: direct, default resolver, raw resolver", async (kind) => {
	const schema =
		kind === "quantity"
			? z.object({ value: z.string().transform(Number) })
			: z.object({ value: z.string().transform((value) => `${value}!`) });
	const server = vi.fn(async ({ parsedInput }) => parsedInput);
	const action = createSafeActionClient()
		.inputSchema(schema)
		.action(server as any);
	const direct = await action({ value: "2" });
	expect(direct.data).toEqual({ value: kind === "quantity" ? 2 : "2!" });
	server.mockClear();
	const submittedAction = vi.fn(action);
	const { result, unmount } = renderHook(() =>
		useHookFormAction(submittedAction as any, zodResolver(schema) as any, {
			formProps: { defaultValues: { value: "2" } },
		})
	);
	await act(async () => {
		await result.current.handleSubmitWithAction();
	});
	expect(submittedAction).toHaveBeenCalledTimes(1);
	if (kind === "quantity") expect(server).not.toHaveBeenCalled();
	else expect(server.mock.calls[0]?.[0].parsedInput).toEqual({ value: "2!!" });
	unmount();
	server.mockClear();
	submittedAction.mockClear();
	const raw = renderHook(() =>
		useHookFormAction(submittedAction as any, zodResolver(schema, undefined, { raw: true }) as any, {
			formProps: { defaultValues: { value: "2" } },
		})
	);
	await act(async () => {
		await raw.result.current.handleSubmitWithAction();
	});
	expect(submittedAction).toHaveBeenCalledTimes(1);
	expect(server).toHaveBeenCalledTimes(1);
	expect(server.mock.calls[0]?.[0].parsedInput).toEqual({ value: kind === "quantity" ? 2 : "2!" });
});
