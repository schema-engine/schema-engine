import { type FormEngineRuntime, isNormalizedElementConfig } from '@schema-engine/forms';
import { loggableError, logger } from './logger.js';

const restored = new WeakMap<object, { readonly engine: FormEngineRuntime; readonly config: object }>();

/**
 * An array's config with its children as the engine knows them, which its rows are shaped and rendered from.
 *
 * @remarks
 * What the engine marks on a child, such as that it holds a list of its own, is lost by a config that travelled through
 * server markup and by a copy a custom render made. Such a child is validated again on its own, so it keeps what the
 * render gave it. One the engine refuses is kept as given, and the failure is logged. The same object comes back for
 * the same config.
 */
export function withEngineChildren<TConfig extends { readonly elements: readonly object[] }>(
	config: TConfig,
	engine: FormEngineRuntime,
): TConfig {
	if (config.elements.every(isNormalizedElementConfig)) return config;
	const known = restored.get(config);
	if (known?.engine === engine) return known.config as TConfig;
	const elements = config.elements.map((element) => {
		if (isNormalizedElementConfig(element)) return element;
		try {
			return engine.validateElement(element);
		} catch (error) {
			logger.error('An array child is not valid for its engine, so it renders as given', loggableError(error));
			return element;
		}
	});
	const result = { ...config, elements };
	restored.set(config, { engine, config: result });
	return result;
}
