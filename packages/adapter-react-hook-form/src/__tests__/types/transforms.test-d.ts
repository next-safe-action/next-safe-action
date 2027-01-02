import { zodResolver } from "@hookform/resolvers/zod";
import { createSafeActionClient } from "next-safe-action";
import type { Resolver } from "react-hook-form";
import { expectTypeOf, test } from "vitest";
import { z } from "zod";
import { useHookFormAction, useHookFormOptimisticAction } from "../../hooks";
import type { InferUseHookFormActionHookReturn, InferUseHookFormOptimisticActionHookReturn } from "../../hooks.types";

const schema = z.object({ quantity: z.string().transform(Number) });
const action = createSafeActionClient()
	.inputSchema(schema)
	.action(async ({ parsedInput }) => parsedInput);
declare const anyResolver: Resolver<{ quantity: string }, any, any>;
declare const unrelatedResolver: Resolver<{ quantity: string }, any, { unrelated: boolean }>;
const rawResolver = zodResolver(schema, undefined, { raw: true });

test("resolver output is inferred for both hooks", () => {
	// @ts-expect-error Resolver output must match the schema input or output.
	useHookFormAction(action, unrelatedResolver);
	const fallback = useHookFormAction(action, anyResolver);
	const optimisticFallback = useHookFormOptimisticAction(action, anyResolver, {
		actionProps: { currentState: 0, updateFn: (state) => state },
	});
	fallback.form.handleSubmit((values) => expectTypeOf(values.quantity).toEqualTypeOf<number>());
	optimisticFallback.form.handleSubmit((values) => expectTypeOf(values.quantity).toEqualTypeOf<number>());
	const raw = useHookFormAction(action, rawResolver);
	const parsed = useHookFormAction(action, zodResolver(schema));
	const optimistic = useHookFormOptimisticAction(action, rawResolver, {
		actionProps: { currentState: 0, updateFn: (state, input) => state + Number(input.quantity) },
	});
	const parsedOptimistic = useHookFormOptimisticAction(action, zodResolver(schema), {
		actionProps: { currentState: 0, updateFn: (state) => state },
	});

	type RawReturn = InferUseHookFormActionHookReturn<typeof action, any, z.input<typeof schema>>;
	type RawOptimisticReturn = InferUseHookFormOptimisticActionHookReturn<
		typeof action,
		number,
		any,
		z.input<typeof schema>
	>;
	expectTypeOf(raw.form).toEqualTypeOf<RawReturn["form"]>();
	expectTypeOf(optimistic.form).toEqualTypeOf<RawOptimisticReturn["form"]>();
	raw.form.handleSubmit((values) => expectTypeOf(values.quantity).toEqualTypeOf<string>());
	parsed.form.handleSubmit((values) => expectTypeOf(values.quantity).toEqualTypeOf<number>());
	optimistic.form.handleSubmit((values) => expectTypeOf(values.quantity).toEqualTypeOf<string>());
	parsedOptimistic.form.handleSubmit((values) => expectTypeOf(values.quantity).toEqualTypeOf<number>());
	expectTypeOf(raw.action.executeAsync).parameter(0).toEqualTypeOf<{ quantity: string }>();
	// @ts-expect-error Actions accept schema input, not transformed output.
	void raw.action.executeAsync({ quantity: 2 });
});
