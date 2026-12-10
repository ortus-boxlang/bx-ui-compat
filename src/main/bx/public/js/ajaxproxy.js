/**
 * BoxLang AJAX Proxy JavaScript
 * Enhanced functionality for AJAX proxy components
 */

(function () {
	"use strict";

	// Ensure BoxLang AJAX is available
	if (!window.BoxLangAjax) {
		console.error("BoxLang AJAX core not loaded");
		return;
	}

	// AJAX Proxy utilities
	BoxLangAjax.components.ajaxproxy = {
		/**
		 * Create a dynamic proxy for a CFC
		 */
		createCFCProxy: function (cfcPath, jsClassName = null) {
			if (!jsClassName) {
				// Derive class name from dotted path (com.example.OrderService) or file path (/path/OrderService.cfc)
				const base = cfcPath.split("/").pop();
				jsClassName =
					base.includes(".") && !/\.(cfc|bx)$/i.test(base)
						? base.split(".").pop()
						: base.replace(/\.(cfc|bx)$/i, "");
			}

			// Don't create if already exists
			if (window[jsClassName]) {
				console.warn("Proxy class already exists:", jsClassName);
				return window[jsClassName];
			}

			class CFCProxy {
				constructor() {
					this.cfcPath = cfcPath;
					this.timeout = 30000;
					this.retryAttempts = 3;
					this.httpMethod = "POST";
					this.returnFormat = "json";
				}

				// Generic method caller using Fetch API
				async callMethod(methodName, args = {}, options = {}) {
					const url = options.url || this.cfcPath;
					const formData = new FormData();
					formData.append("method", methodName);
					formData.append("returnFormat", "json");

					// Add method arguments
					if (args && typeof args === "object") {
						formData.append(
							"argumentCollection",
							window.BXUICompat.JSON
								? window.BXUICompat.JSON.encode(args)
								: JSON.stringify(args),
						);
					}

					const fetchOptions = {
						method: "POST",
						body: formData,
						headers: {
							"X-Requested-With": "XMLHttpRequest",
						},
						timeout: options.timeout || this.timeout,
					};

					return BoxLangAjax.utils
						.fetchContent(url, fetchOptions)
						.then((result) => {
							if (this.callbackHandler)
								this.callbackHandler(result);
							return result;
						})
						.catch((error) => {
							if (this.errorHandler)
								this.errorHandler(-1, error.message);
							throw error;
						});
				}

				// Convenience method for synchronous-looking calls
				call(
					methodName,
					args = {},
					callback = null,
					errorCallback = null,
				) {
					this.callMethod(methodName, args)
						.then((result) => {
							if (callback && typeof callback === "function") {
								callback(result);
							}
						})
						.catch((error) => {
							if (
								errorCallback &&
								typeof errorCallback === "function"
							) {
								errorCallback(
									error.message || "Unknown error",
									error,
								);
							} else {
								console.error("CFC Method Call Failed:", error);
							}
						});
				}

				// Chainable setters (Adobe-compatible)
				setCallbackHandler(fn) {
					this.callbackHandler = fn;
					return this;
				}
				setErrorHandler(fn) {
					this.errorHandler = fn;
					return this;
				}
				setHTTPMethod(method) {
					this.httpMethod = method;
					return this;
				}
				setQueryFormat(format) {
					this.queryFormat = format;
					return this;
				}
				setReturnFormat(format) {
					this.returnFormat = format || "json";
					return this;
				}
				setSyncMode(bool) {
					console.warn(
						"[AjaxProxy] setSyncMode is deprecated — sync XHR is not supported. Using async.",
					);
					return this;
				}

				// Set timeout for all calls
				setTimeout(timeout) {
					this.timeout = timeout;
					return this;
				}

				// Set retry attempts
				setRetryAttempts(attempts) {
					this.retryAttempts = attempts;
					return this;
				}
			}

			// Expose the constructor (class) globally so callers can do `new jsClassName()`.
			// Adobe semantics: <cfajaxproxy jsclassname="objX"> defines an instantiable
			// class `objX`, not a pre-created instance.
			window[jsClassName] = CFCProxy;

			// Store reference in BoxLang namespace
			if (!BoxLangAjax.proxies) {
				BoxLangAjax.proxies = {};
			}
			BoxLangAjax.proxies[jsClassName] = CFCProxy;

			return CFCProxy;
		},

		/**
		 * Get or create proxy by name
		 */
		getProxy: function (proxyName) {
			return BoxLangAjax.proxies
				? BoxLangAjax.proxies[proxyName]
				: window[proxyName];
		},

		/**
		 * List all available proxies
		 */
		listProxies: function () {
			return BoxLangAjax.proxies ? Object.keys(BoxLangAjax.proxies) : [];
		},

		/**
		 * Remove a proxy
		 */
		removeProxy: function (proxyName) {
			if (BoxLangAjax.proxies && BoxLangAjax.proxies[proxyName]) {
				delete BoxLangAjax.proxies[proxyName];
			}
			if (window[proxyName]) {
				delete window[proxyName];
			}
		},
	};

	// -----------------------------------------------------------------------
	// Column-format to row-format conversion
	// Adobe column format:  { COLUMNS: ["col1","col2"], DATA: [[1,"Alice"],[2,"Bob"]] }
	// Row format:           [{ col1: 1, col2: "Alice" }, { col1: 2, col2: "Bob" }]
	// -----------------------------------------------------------------------

	/**
	 * Convert a column-format query response to row-format array of objects.
	 * Returns the original data unchanged if it's not in column format.
	 */
	function convertColumnToRow(data) {
		if (!data || typeof data !== "object" || Array.isArray(data)) {
			return data;
		}
		// Detect column format: top-level COLUMNS + DATA keys
		if (
			!data.COLUMNS ||
			!data.DATA ||
			!Array.isArray(data.COLUMNS) ||
			!Array.isArray(data.DATA)
		) {
			return data;
		}
		var columns = data.COLUMNS;
		var rows = data.DATA;
		var result = [];
		for (var i = 0; i < rows.length; i++) {
			var row = {};
			for (var j = 0; j < columns.length; j++) {
				row[columns[j]] = rows[i][j] !== undefined ? rows[i][j] : null;
			}
			result.push(row);
		}
		return result;
	}

	// -----------------------------------------------------------------------
	// Expose BXUICompat.AjaxProxy public facade
	// -----------------------------------------------------------------------
	window.BXUICompat = window.BXUICompat || {};

	window.BXUICompat.AjaxProxy = {
		/**
		 * Create/register a CFC proxy class (CF-compatible API).
		 * Returns the constructor function (or the prototype if isPrototype=true).
		 */
		init: function (cfcPath, jsClassName, isPrototype) {
			var proxyClass = BoxLangAjax.components.ajaxproxy.createCFCProxy(
				cfcPath,
				jsClassName,
			);
			if (isPrototype) return proxyClass.prototype;
			return proxyClass;
		},

		/**
		 * Invoke a method on a proxy object.
		 */
		invoke: function (proxyObj, methodName, token, args, context) {
			var targetUrl = proxyObj.cfcPath;
			var httpMethod = (proxyObj.httpMethod || "POST").toUpperCase();
			var returnFormat = proxyObj.returnFormat || "json";
			var queryFormat = proxyObj.queryFormat || "";

			var params =
				"method=" +
				encodeURIComponent(methodName) +
				"&returnFormat=" +
				encodeURIComponent(returnFormat);
			if (queryFormat) {
				params += "&queryFormat=" + encodeURIComponent(queryFormat);
			}
			if (token) {
				params += "&_cf_ajaxproxytoken=" + encodeURIComponent(token);
			}
			if (args) {
				var jsonArgs = window.BXUICompat.JSON
					? window.BXUICompat.JSON.encode(args)
					: JSON.stringify(args);
				params += "&argumentCollection=" + encodeURIComponent(jsonArgs);
			}

			var fetchUrl = targetUrl;
			var fetchOptions = {
				method: httpMethod,
				headers: { "X-Requested-With": "XMLHttpRequest" },
			};

			if (httpMethod === "POST") {
				fetchOptions.headers["Content-Type"] =
					"application/x-www-form-urlencoded";
				fetchOptions.body = params;
			} else {
				fetchUrl += (fetchUrl.indexOf("?") === -1 ? "?" : "&") + params;
			}

			return BoxLangAjax.utils
				.fetchContent(fetchUrl, fetchOptions)
				.then(function (data) {
					// Decode JSON string if returnFormat is json (CF endpoints often return text/html Content-Type)
					if (typeof data === "string") {
						try {
							data = window.BXUICompat.JSON
								? window.BXUICompat.JSON.decode(data)
								: JSON.parse(data);
						} catch (e) {
							// Leave as string if not valid JSON
						}
					}
					// Convert column-format response to row format when queryFormat=column
					if (
						queryFormat &&
						queryFormat.toLowerCase() === "column" &&
						typeof data === "object" &&
						!Array.isArray(data)
					) {
						data = convertColumnToRow(data);
					}
					if (proxyObj.callbackHandler)
						proxyObj.callbackHandler(data, context);
					return data;
				})
				.catch(function (err) {
					if (proxyObj.errorHandler) {
						proxyObj.errorHandler(-1, err.message, context);
					} else {
						window.BXUICompat.handleError(
							null,
							"AjaxProxy.invoke error: " + err.message,
							"http",
						);
					}
					throw err;
				});
		},
	};

	// Register Bind.cfcBindHandler now that AjaxProxy is available
	if (window.BXUICompat.Bind) {
		window.BXUICompat.Bind.cfcBindHandler = function (event, params) {
			var args = {};
			var expr = params.bindExpr;
			for (var i = 0; i < expr.length; i++) {
				var val;
				if (expr[i].length === 2) {
					val = expr[i][1];
				} else {
					val = window.BXUICompat.Bind.getBindElementValue(
						expr[i][1],
						expr[i][2],
						expr[i][3],
						false,
					);
				}
				args[expr[i][0]] = val;
			}

			var proxyObj = {
				cfcPath: params.cfc,
				httpMethod: params.httpMethod || "GET",
				async: true,
				callbackHandler: function (result, ctx) {
					window.BXUICompat.Bind.assignValue(
						ctx.bindTo,
						ctx.bindToAttr,
						result,
						ctx.bindToParams,
					);
				},
				errorHandler: params.errorHandler,
			};

			var ctx = {
				bindTo: params.bindTo,
				bindToAttr: params.bindToAttr,
				bindToParams: params.bindToParams,
			};

			window.BXUICompat.AjaxProxy.invoke(
				proxyObj,
				params.cfcFunction,
				params._cf_ajaxproxytoken,
				args,
				ctx,
			);
		};
		window.BXUICompat.Bind.cfcBindHandler._cf_bindhandler = true;
	}

	// Keep internal reference pointing to the public facade
	BoxLangAjax.components.ajaxproxy._bxUICompat = window.BXUICompat.AjaxProxy;
})();
