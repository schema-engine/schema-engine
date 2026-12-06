import type { ElementType } from 'react';
import { StepHeaderConfigSchema, stepHeaderContent } from '@schema-engine/forms/recipes/built-in';
import { useActiveStep, useViewConfig, useViewContext } from '@schema-engine/forms-react/hooks';
import { cn } from '@/components/schema-engine/forms/lib/utils';

const titleSizes = {
	sm: 'text-xl',
	md: 'text-2xl',
	lg: 'text-4xl',
} as const;

export function StepHeader() {
	const { form, kind } = useViewContext();
	const step = useActiveStep();
	const config = useViewConfig('header', StepHeaderConfigSchema);
	const { showTitle, showDescription, size, align, titleAs, inheritColor, counterPlacement } = config;

	const { title, description, counter: counterText } = stepHeaderContent(config, { kind, form, step });
	const Title = titleAs as ElementType;

	if (!title && !description && !counterText) return null;
	const hidden = !(showTitle && title) && !(showDescription && description) && !counterText;

	return (
		<header
			data-align={align}
			className={cn(
				'se-step-header',
				inheritColor && 'se-step-header--inherit-color text-inherit',
				hidden && 'se-step-header--hidden sr-only',
			)}
		>
			{counterText && counterPlacement === 'before' ? (
				<p className={cn('text-sm text-muted-foreground', inheritColor && 'text-inherit opacity-80')}>
					{counterText}
				</p>
			) : null}
			{title ? (
				<Title className={showTitle ? cn('font-bold tracking-tight', titleSizes[size]) : 'sr-only'}>
					{title}
				</Title>
			) : null}
			{showDescription && description ? (
				<p className={cn('text-muted-foreground', inheritColor && 'text-inherit opacity-80')}>{description}</p>
			) : null}
			{counterText && counterPlacement === 'after' ? (
				<p className={cn('text-sm text-muted-foreground', inheritColor && 'text-inherit opacity-80')}>
					{counterText}
				</p>
			) : null}
		</header>
	);
}
