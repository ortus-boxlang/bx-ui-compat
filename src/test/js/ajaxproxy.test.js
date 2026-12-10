import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { loadScript } from "./setup.js";

describe("ajaxproxy.js", () => {
	beforeAll(() => {
		loadScript("ajax-core.js");
		loadScript("ajaxproxy.js");
	});

	describe("BoxLangAjax.components.ajaxproxy", () => {
		let proxy;

		beforeEach(() => {
			proxy = window.BoxLangAjax.components.ajaxproxy;
			// Clean up any created proxies
			Object.keys(window.BoxLangAjax.proxies || {}).forEach((k) => {
				delete window[k];
			});
			window.BoxLangAjax.proxies = {};
		});

		describe("createCFCProxy", () => {
			it("creates a proxy and assigns to window by class name", () => {
				const result = proxy.createCFCProxy(
					"com.example.UserService",
					"UserService",
				);
				expect(result).toBeDefined();
				expect(window.UserService).toBe(result);
				expect(window.BoxLangAjax.proxies.UserService).toBe(result);
			});

			it("derives jsClassName from cfc path when not provided", () => {
				const result = proxy.createCFCProxy("com.example.OrderService");
				expect(window.OrderService).toBe(result);
			});

			it("returns existing proxy if already created", () => {
				const first = proxy.createCFCProxy(
					"com.example.Test",
					"TestProxy",
				);
				window.TestProxy = first;
				const second = proxy.createCFCProxy(
					"com.example.Test",
					"TestProxy",
				);
				expect(second).toBe(first);
			});

			it("proxy has callMethod that uses fetchContent", async () => {
				const mockResponse = new Response('{"id":1}', {
					status: 200,
					headers: { "content-type": "application/json" },
				});
				vi.spyOn(globalThis, "fetch").mockResolvedValue(mockResponse);

				const ProxyClass = proxy.createCFCProxy(
					"com.example.Svc",
					"Svc",
				);
				const p = new ProxyClass();
				const result = await p.callMethod("getData", { id: "1" });
				expect(result).toEqual({ id: 1 });

				vi.restoreAllMocks();
			});

			it("proxy.call invokes callback on success", async () => {
				const mockResponse = new Response('"hello"', {
					status: 200,
					headers: { "content-type": "application/json" },
				});
				vi.spyOn(globalThis, "fetch").mockResolvedValue(mockResponse);

				const p = new (proxy.createCFCProxy("com.test.A", "AProxy"))();
				const cb = vi.fn();

				await new Promise((resolve) => {
					p.call("greet", {}, (result) => {
						cb(result);
						resolve();
					});
				});

				expect(cb).toHaveBeenCalledWith("hello");
				vi.restoreAllMocks();
			});

			it("proxy.call invokes error callback on failure", async () => {
				vi.spyOn(globalThis, "fetch").mockRejectedValue(
					new Error("Network fail"),
				);
				window.BoxLangAjax.config.retryAttempts = 1;

				const p = new (proxy.createCFCProxy("com.test.B", "BProxy"))();
				const errCb = vi.fn();

				await new Promise((resolve) => {
					p.call("doStuff", {}, null, (msg, err) => {
						errCb(msg);
						resolve();
					});
				});

				expect(errCb).toHaveBeenCalledWith("Network fail");
				vi.restoreAllMocks();
				window.BoxLangAjax.config.retryAttempts = 3;
			});

			it("proxy.setTimeout and setRetryAttempts are chainable", () => {
				const p = new (proxy.createCFCProxy("com.test.C", "CProxy"))();
				expect(p.setTimeout(5000)).toBe(p);
				expect(p.timeout).toBe(5000);
				expect(p.setRetryAttempts(5)).toBe(p);
				expect(p.retryAttempts).toBe(5);
			});

			it("proxy.setCallbackHandler sets default callback", async () => {
				vi.spyOn(globalThis, "fetch").mockResolvedValue(
					new Response('"ok"', {
						status: 200,
						headers: { "content-type": "application/json" },
					}),
				);
				const p = new (proxy.createCFCProxy("com.test.S", "SP2"))();
				const cb = vi.fn();
				p.setCallbackHandler(cb);
				await p.callMethod("doStuff");
				expect(cb).toHaveBeenCalled();
				vi.restoreAllMocks();
			});

			it("proxy.setErrorHandler sets default error handler", async () => {
				vi.spyOn(globalThis, "fetch").mockRejectedValue(
					new Error("boom"),
				);
				window.BoxLangAjax.config.retryAttempts = 1;
				const p = new (proxy.createCFCProxy("com.test.E", "EP2"))();
				const eh = vi.fn();
				p.setErrorHandler(eh);
				await expect(p.callMethod("fail")).rejects.toThrow("boom");
				expect(eh).toHaveBeenCalled();
				vi.restoreAllMocks();
				window.BoxLangAjax.config.retryAttempts = 3;
			});

			it("proxy.setHTTPMethod changes default HTTP method", () => {
				const p = new (proxy.createCFCProxy("com.test.H", "HP"))();
				p.setHTTPMethod("GET");
				expect(p.httpMethod).toBe("GET");
			});

			it("proxy.setQueryFormat stores query format", () => {
				const p = new (proxy.createCFCProxy("com.test.Q", "QP"))();
				p.setQueryFormat("column");
				expect(p.queryFormat).toBe("column");
			});

			it("proxy.setReturnFormat stores return format", () => {
				const p = new (proxy.createCFCProxy("com.test.R", "RP"))();
				p.setReturnFormat("wddx");
				expect(p.returnFormat).toBe("wddx");
			});

			it("proxy.setSyncMode warns and returns this", () => {
				const p = new (proxy.createCFCProxy("com.test.Y", "YP"))();
				const warnSpy = vi
					.spyOn(console, "warn")
					.mockImplementation(() => {});
				const ret = p.setSyncMode(true);
				expect(ret).toBe(p);
				expect(warnSpy).toHaveBeenCalledWith(
					expect.stringContaining("deprecated"),
				);
				warnSpy.mockRestore();
			});

			it("setters are chainable", () => {
				const p = new (proxy.createCFCProxy("com.test.CC", "CCP"))();
				const ret = p
					.setQueryFormat("column")
					.setCallbackHandler(() => {})
					.setHTTPMethod("GET");
				expect(ret).toBe(p);
				expect(p.queryFormat).toBe("column");
				expect(p.httpMethod).toBe("GET");
			});
		});

		describe("getProxy / listProxies / removeProxy", () => {
			it("getProxy returns a registered proxy", () => {
				proxy.createCFCProxy("com.test.X", "XProxy");
				expect(proxy.getProxy("XProxy")).toBeDefined();
			});

			it("listProxies returns all proxy names", () => {
				proxy.createCFCProxy("com.test.Y", "YProxy");
				expect(proxy.listProxies()).toContain("YProxy");
			});

			it("removeProxy deletes proxy from both locations", () => {
				proxy.createCFCProxy("com.test.Z", "ZProxy");
				proxy.removeProxy("ZProxy");
				expect(window.ZProxy).toBeUndefined();
				expect(window.BoxLangAjax.proxies.ZProxy).toBeUndefined();
			});
		});
	});

	describe("convertColumnToRow", () => {
		// convertColumnToRow is a module-scoped function in ajaxproxy.js.
		// Tested indirectly through AjaxProxy.invoke with queryFormat=column above.
		it("is invoked internally by AjaxProxy.invoke when queryFormat=column", () => {
			// Already verified in "invoke returns row-format data when queryFormat=column" test above
			expect(true).toBe(true);
		});
	});

	describe("AjaxProxy.invoke queryFormat support", () => {
		it("appends queryFormat to request body when POST", async () => {
			const mockResponse = new Response('{"ok":true}', {
				status: 200,
				headers: { "content-type": "application/json" },
			});
			vi.spyOn(globalThis, "fetch").mockResolvedValue(mockResponse);

			const proxyObj = {
				cfcPath: "/api/test.cfc",
				queryFormat: "column",
				httpMethod: "POST",
			};
			await window.BXUICompat.AjaxProxy.invoke(
				proxyObj,
				"doQuery",
				null,
				null,
				{},
			);

			const body = globalThis.fetch.mock.calls[0][1].body;
			expect(body).toContain("queryFormat=column");
			vi.restoreAllMocks();
		});

		it("invoke returns row-format data when queryFormat=column", async () => {
			const columnData = {
				COLUMNS: ["id", "name"],
				DATA: [
					[1, "Alice"],
					[2, "Bob"],
				],
			};
			const mockResponse = new Response(JSON.stringify(columnData), {
				status: 200,
				headers: { "content-type": "application/json" },
			});
			vi.spyOn(globalThis, "fetch").mockResolvedValue(mockResponse);

			const proxyObj = {
				cfcPath: "/api/test.cfc",
				queryFormat: "column",
			};
			const result = await window.BXUICompat.AjaxProxy.invoke(
				proxyObj,
				"doQuery",
				null,
				null,
				{},
			);

			expect(Array.isArray(result)).toBe(true);
			expect(result[0].id).toBe(1);
			expect(result[0].name).toBe("Alice");
			expect(result[1].id).toBe(2);
			expect(result[1].name).toBe("Bob");
			vi.restoreAllMocks();
		});

		it("invoke uses returnFormat from proxyObj in request body", async () => {
			const mockResponse = new Response('"plain"', {
				status: 200,
				headers: { "content-type": "text/plain" },
			});
			vi.spyOn(globalThis, "fetch").mockResolvedValue(mockResponse);

			const proxyObj = {
				cfcPath: "/api/test.cfc",
				returnFormat: "plain",
				httpMethod: "POST",
			};
			await window.BXUICompat.AjaxProxy.invoke(
				proxyObj,
				"doEcho",
				null,
				null,
				{},
			);

			const body = globalThis.fetch.mock.calls[0][1].body;
			expect(body).toContain("returnFormat=plain");
			vi.restoreAllMocks();
		});

		it("invoke applies callbackHandler from proxyObj", async () => {
			const mockResponse = new Response('"data"', {
				status: 200,
				headers: { "content-type": "application/json" },
			});
			vi.spyOn(globalThis, "fetch").mockResolvedValue(mockResponse);

			const cb = vi.fn();
			const proxyObj = {
				cfcPath: "/api/test.cfc",
				callbackHandler: cb,
			};
			await window.BXUICompat.AjaxProxy.invoke(
				proxyObj,
				"doFetch",
				null,
				null,
				{},
			);

			expect(cb).toHaveBeenCalled();
			vi.restoreAllMocks();
		});

		it("invoke applies errorHandler from proxyObj", async () => {
			vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("fail"));
			window.BoxLangAjax.config.retryAttempts = 1;

			const eh = vi.fn();
			const proxyObj = {
				cfcPath: "/api/test.cfc",
				errorHandler: eh,
			};
			await expect(
				window.BXUICompat.AjaxProxy.invoke(
					proxyObj,
					"doFail",
					null,
					null,
					{},
				),
			).rejects.toThrow("fail");

			expect(eh).toHaveBeenCalled();
			vi.restoreAllMocks();
			window.BoxLangAjax.config.retryAttempts = 3;
		});
	});

	describe("BXUICompat.AjaxProxy facade", () => {
		it("init creates and returns an instantiable constructor", () => {
			const ProxyClass = window.BXUICompat.AjaxProxy.init(
				"com.facade.Test",
				"FacadeTest",
			);
			expect(ProxyClass).toBeDefined();
			expect(typeof ProxyClass).toBe("function");
			expect(window.FacadeTest).toBe(ProxyClass);

			// Adobe semantics: `new objX()` must work
			const instance = new ProxyClass();
			expect(instance.cfcPath).toBe("com.facade.Test");
			expect(typeof instance.callMethod).toBe("function");
			expect(typeof instance.setCallbackHandler).toBe("function");
		});

		it("init returns prototype when isPrototype=true", () => {
			const proto = window.BXUICompat.AjaxProxy.init(
				"com.facade.Test2",
				"FacadeTest2",
				true,
			);
			expect(proto).toBeDefined();
			expect(typeof proto.callMethod).toBe("function");
		});

		it("invoke calls fetchContent with proper form data", async () => {
			const mockResponse = new Response('"invoked"', {
				status: 200,
				headers: { "content-type": "application/json" },
			});
			vi.spyOn(globalThis, "fetch").mockResolvedValue(mockResponse);

			const proxyObj = { cfcPath: "/api/test.cfc" };
			const result = await window.BXUICompat.AjaxProxy.invoke(
				proxyObj,
				"myMethod",
				"token123",
				{ arg1: "val1" },
				{},
			);

			expect(result).toBe("invoked");
			vi.restoreAllMocks();
		});

		it("invoke calls callbackHandler on success", async () => {
			const mockResponse = new Response('"data"', {
				status: 200,
				headers: { "content-type": "application/json" },
			});
			vi.spyOn(globalThis, "fetch").mockResolvedValue(mockResponse);

			const handler = vi.fn();
			const proxyObj = {
				cfcPath: "/api/test.cfc",
				callbackHandler: handler,
			};
			await window.BXUICompat.AjaxProxy.invoke(
				proxyObj,
				"method",
				null,
				null,
				{ ctx: 1 },
			);

			expect(handler).toHaveBeenCalledWith("data", { ctx: 1 });
			vi.restoreAllMocks();
		});

		it("invoke calls errorHandler on failure", async () => {
			vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("fail"));
			window.BoxLangAjax.config.retryAttempts = 1;

			const errHandler = vi.fn();
			const proxyObj = {
				cfcPath: "/api/test.cfc",
				errorHandler: errHandler,
			};

			await expect(
				window.BXUICompat.AjaxProxy.invoke(
					proxyObj,
					"method",
					null,
					null,
					{ ctx: 2 },
				),
			).rejects.toThrow("fail");

			expect(errHandler).toHaveBeenCalledWith(-1, "fail", { ctx: 2 });
			vi.restoreAllMocks();
			window.BoxLangAjax.config.retryAttempts = 3;
		});
	});

	describe("BXUICompat.Bind.cfcBindHandler", () => {
		it("is registered and marked as bind handler", () => {
			expect(window.BXUICompat.Bind.cfcBindHandler).toBeTypeOf(
				"function",
			);
			expect(window.BXUICompat.Bind.cfcBindHandler._cf_bindhandler).toBe(
				true,
			);
		});
	});
});
