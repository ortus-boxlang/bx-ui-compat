/**
 * [BoxLang]
 *
 * Copyright [2023] [Ortus Solutions, Corp]
 *
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not use this file except in compliance with the
 * License. You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software distributed under the License is distributed on an "AS IS"
 * BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the License for the specific language
 * governing permissions and limitations under the License.
 */
package ortus.boxlang.compat.ui.components;

import static com.google.common.truth.Truth.assertThat;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Comparator;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import ortus.boxlang.compat.ui.BaseIntegrationTest;
import ortus.boxlang.runtime.scopes.Key;
import ortus.boxlang.runtime.types.exceptions.CustomException;

public class AjaxProxyTest extends BaseIntegrationTest {

	private static final Path FIXTURE_DIR = Paths.get( "./src_test_fixtures_proxy" );

	@BeforeAll
	public static void setupFixtures() throws IOException {
		Files.createDirectories( Paths.get( "./myapp/components" ) );
		Files.writeString( Paths.get( "./myapp/components/UserService.cfc" ), "component { function getData() { return 1; } }" );

		Files.createDirectories( Paths.get( "./services" ) );
		Files.writeString( Paths.get( "./services/DataService.cfc" ), "component { function getData() { return 1; } }" );
		Files.writeString( Paths.get( "./services/TestService.cfc" ), "component { function initialize() { return true; } }" );
		Files.writeString( Paths.get( "./services/ArgsService.cfc" ),
		    "component { function init( required string apiKey ) { variables.apiKey = arguments.apiKey; } function getData() { return 1; } }" );
		Files.writeString( Paths.get( "./services/RemoteService.cfc" ),
		    "component { remote function insert_min() { return 1; } remote function update() { return 2; } remote function delete( required numeric id ) { return id; } }" );

		Files.writeString( Paths.get( "./mycomponent.cfc" ), "component { function getData() { return 1; } }" );
		Files.writeString( Paths.get( "./userservice.cfc" ), "component { function getUsers() { return []; } }" );

		Files.createDirectories( Paths.get( "./test" ) );
		Files.writeString( Paths.get( "./test/Service.cfc" ), "component { function getData() { return 1; } }" );

		Files.writeString( Paths.get( "./BoxSample.bx" ), "class { function getData() { return 1; } }" );
		Files.writeString( Paths.get( "./ArgsSample.bx" ), "class { function init( required string apiKey ) { } }" );
	}

	@AfterAll
	public static void teardownFixtures() throws IOException {
		deleteIfExists( Paths.get( "./myapp" ) );
		deleteIfExists( Paths.get( "./services" ) );
		deleteIfExists( Paths.get( "./test" ) );
		Files.deleteIfExists( Paths.get( "./mycomponent.cfc" ) );
		Files.deleteIfExists( Paths.get( "./userservice.cfc" ) );
		Files.deleteIfExists( Paths.get( "./BoxSample.bx" ) );
		Files.deleteIfExists( Paths.get( "./ArgsSample.bx" ) );
	}

	private static void deleteIfExists( Path path ) throws IOException {
		if ( Files.exists( path ) ) {
			Files.walk( path )
			    .sorted( Comparator.reverseOrder() )
			    .forEach( p -> {
				    try {
					    Files.delete( p );
				    } catch ( IOException ignored ) {
				    }
			    } );
		}
	}

	@DisplayName( "It can create a CFC proxy with default class name" )
	@Test
	public void testCFCProxyDefaultClassName() {
		runtime.executeSource(
		    """
		    bx:ajaxproxy cfc="myapp.components.UserService" {
		    }
		    result = getBoxContext().getBuffer().toString()
		    """,
		    context
		);

		String output = variables.getAsString( Key.of( "result" ) );
		assertThat( output ).contains( "<script type=\"text/javascript\">" );
		assertThat( output ).contains( "window.UserService" );
		assertThat( output ).contains( "cfcPath = '/myapp/components/UserService.cfc'" );
		assertThat( output ).contains( "callMethod" );
		assertThat( output ).contains( "prototype.setCallbackHandler" );
	}

	@DisplayName( "It can create a CFC proxy with custom class name" )
	@Test
	public void testCFCProxyCustomClassName() {
		runtime.executeSource(
		    """
		    bx:ajaxproxy cfc="services.DataService" jsclassname="MyDataProxy" {
		    }
		    result = getBoxContext().getBuffer().toString()
		    """,
		    context
		);

		String output = variables.getAsString( Key.of( "result" ) );
		assertThat( output ).contains( "window.MyDataProxy" );
		assertThat( output ).contains( "cfcPath = '/services/DataService.cfc'" );
		assertThat( output ).contains( "function MyDataProxy()" );
	}

	@DisplayName( "It generates per-method functions on the prototype for remote CFC methods" )
	@Test
	public void testRemoteMethodsOnPrototype() {
		runtime.executeSource(
		    """
		    bx:ajaxproxy cfc="services.RemoteService" jsclassname="RemoteProxy" {
		    }
		    result = getBoxContext().getBuffer().toString()
		    """,
		    context
		);

		String output = variables.getAsString( Key.of( "result" ) );
		assertThat( output ).contains( "function RemoteProxy()" );
		assertThat( output ).contains( "window.RemoteProxy" );
		assertThat( output ).contains( "RemoteProxy.prototype.insert_min" );
		assertThat( output ).contains( "RemoteProxy.prototype.update" );
		assertThat( output ).contains( "RemoteProxy.prototype.delete" );
		assertThat( output ).contains( "RemoteProxy.prototype.setCallbackHandler" );
		assertThat( output ).contains( "RemoteProxy.prototype.callMethod" );
		// Must be an instantiable constructor, not an instance assignment
		assertThat( output ).contains( "window.RemoteProxy = RemoteProxy" );
		assertThat( output ).doesNotContain( "new RemoteProxy()" );
	}

	@DisplayName( "It can execute bind expressions for CFC methods" )
	@Test
	public void testBindExpressionCFC() {
		runtime.executeSource(
		    """
		    bx:ajaxproxy bind="cfc:mycomponent.getData(param1,param2)" onSuccess="handleSuccess" onError="handleError" {
		    }
		    result = getBoxContext().getBuffer().toString()
		    """,
		    context
		);

		String output = variables.getAsString( Key.of( "result" ) );
		assertThat( output ).contains( "<script type=\"text/javascript\">" );
		assertThat( output ).contains( "formData.append('method', 'getData')" );
		assertThat( output ).contains( "fetch('/mycomponent.cfc'" );
		assertThat( output ).contains( "formData.append('param1', 'param1')" );
		assertThat( output ).contains( "formData.append('param2', 'param2')" );
		assertThat( output ).contains( "handleSuccess(result)" );
		assertThat( output ).contains( "handleError(error.message" );
	}

	@DisplayName( "It handles bind expressions without parameters" )
	@Test
	public void testBindExpressionNoParams() {
		runtime.executeSource(
		    """
		    bx:ajaxproxy bind="cfc:userservice.getUsers()" onSuccess="displayUsers" {
		    }
		    result = getBoxContext().getBuffer().toString()
		    """,
		    context
		);

		String output = variables.getAsString( Key.of( "result" ) );
		assertThat( output ).contains( "formData.append('method', 'getUsers')" );
		assertThat( output ).contains( "fetch('/userservice.cfc'" );
		assertThat( output ).contains( "displayUsers(result)" );
		// Should not contain parameter appends
		assertThat( output ).doesNotContain( "formData.append('param1'" );
	}

	@DisplayName( "It throws error when both cfc and bind attributes are missing" )
	@Test
	public void testMissingRequiredAttributes() {
		try {
			runtime.executeSource(
			    """
			    bx:ajaxproxy {
			    }
			    """,
			    context
			);
		} catch ( Exception e ) {
			assertThat( e.getMessage() ).contains( "Either cfc or bind attribute is required" );
		}
	}

	@DisplayName( "It can handle both cfc and bind attributes together" )
	@Test
	public void testBothCFCAndBind() {
		runtime.executeSource(
		    """
		    bx:ajaxproxy cfc="services.TestService" jsclassname="TestProxy" bind="cfc:services.TestService.initialize()" {
		    }
		    result = getBoxContext().getBuffer().toString()
		    """,
		    context
		);

		String output = variables.getAsString( Key.of( "result" ) );
		// Should contain both the proxy class definition and bind execution
		assertThat( output ).contains( "window.TestProxy" );
		assertThat( output ).contains( "function TestProxy()" );
		assertThat( output ).contains( "fetch('/services/TestService.cfc'" );
	}

	@DisplayName( "It handles non-CFC bind expressions gracefully" )
	@Test
	public void testNonCFCBindExpression() {
		runtime.executeSource(
		    """
		    bx:ajaxproxy bind="javascript:myFunction()" {
		    }
		    result = getBoxContext().getBuffer().toString()
		    """,
		    context
		);

		String output = variables.getAsString( Key.of( "result" ) );
		// javascript: has no {tokens} so no event listeners, but _bxEval exists
		assertThat( output ).contains( "_bxEval" );
	}

	@DisplayName( "It generates proper Fetch API calls" )
	@Test
	public void testFetchAPIGeneration() {
		runtime.executeSource(
		    """
		    bx:ajaxproxy cfc="test.Service" {
		    }
		    result = getBoxContext().getBuffer().toString()
		    """,
		    context
		);

		String output = variables.getAsString( Key.of( "result" ) );
		assertThat( output ).contains( "callMethod" );
		assertThat( output ).contains( "'POST'" );
		assertThat( output ).contains( "X-Requested-With" );
		assertThat( output ).contains( "doFetch" );
	}

	@DisplayName( "It detects BoxLang .bx classes and uses .bx endpoint" )
	@Test
	public void testBoxLangClassResolution() {
		runtime.executeSource(
		    """
		    bx:ajaxproxy cfc="BoxSample" {
		    }
		    result = getBoxContext().getBuffer().toString()
		    """,
		    context
		);

		String output = variables.getAsString( Key.of( "result" ) );
		assertThat( output ).contains( "cfcPath = '/BoxSample.bx'" );
	}

	@DisplayName( "It resolves the endpoint of a CFC which requires constructor arguments" )
	@Test
	public void testCFCWithConstructorArgs() {
		runtime.executeSource(
		    """
		    bx:ajaxproxy cfc="services.ArgsService" jsclassname="ArgsProxy" {
		    }
		    result = getBoxContext().getBuffer().toString()
		    """,
		    context
		);

		String output = variables.getAsString( Key.of( "result" ) );
		assertThat( output ).contains( "window.ArgsProxy" );
		assertThat( output ).contains( "cfcPath = '/services/ArgsService.cfc'" );
	}

	@DisplayName( "It resolves the endpoint of a BoxLang class which requires constructor arguments" )
	@Test
	public void testBoxLangClassWithConstructorArgs() {
		runtime.executeSource(
		    """
		    bx:ajaxproxy cfc="ArgsSample" {
		    }
		    result = getBoxContext().getBuffer().toString()
		    """,
		    context
		);

		String output = variables.getAsString( Key.of( "result" ) );
		assertThat( output ).contains( "cfcPath = '/ArgsSample.bx'" );
	}

	@DisplayName( "It throws an error when component cannot be located" )
	@Test
	public void testThrowsWhenComponentNotFound() {
		assertThrows( CustomException.class, () -> {
			runtime.executeSource(
			    """
			    bx:ajaxproxy cfc="non.existent.Component" {
			    }
			    """,
			    context
			);
		} );
	}

	// -------------------------------------------------------------------------
	// URL bind expression
	// -------------------------------------------------------------------------

	@DisplayName( "It generates event-driven code for url: bind with {element} tokens" )
	@Test
	public void testURLBindWithToken() {
		runtime.executeSource(
		    """
		    bx:ajaxproxy bind="url:target.cfm?param={elementId}" {}
		    result = getBoxContext().getBuffer().toString()
		    """,
		    context
		);

		String output = variables.getAsString( Key.of( "result" ) );
		assertThat( output ).contains( "_bxFetch" );
		assertThat( output ).contains( "addEventListener" );
		assertThat( output ).contains( "elementId" );
		assertThat( output ).contains( "target" );
	}

	@DisplayName( "It generates event-driven code for url: bind with form:field tokens" )
	@Test
	public void testURLBindWithFormField() {
		runtime.executeSource(
		    """
		    bx:ajaxproxy bind="url:process.cfm?val={myform:field1}" onSuccess="cb" {}
		    result = getBoxContext().getBuffer().toString()
		    """,
		    context
		);

		String output = variables.getAsString( Key.of( "result" ) );
		assertThat( output ).contains( "_bxFetch" );
		assertThat( output ).contains( "addEventListener" );
		assertThat( output ).contains( "myform" );
		assertThat( output ).contains( "field1" );
		assertThat( output ).contains( "cb(result)" );
	}

	@DisplayName( "It generates event-driven code for url: bind with @event suffix" )
	@Test
	public void testURLBindWithEvent() {
		runtime.executeSource(
		    """
		    bx:ajaxproxy bind="url:do.cfm?t={ctrl.inp@keyup}" {}
		    result = getBoxContext().getBuffer().toString()
		    """,
		    context
		);

		String output = variables.getAsString( Key.of( "result" ) );
		assertThat( output ).contains( "keyup" );
		assertThat( output ).contains( "addEventListener" );
	}

	@DisplayName( "It resolves {element} tokens by name when id is absent (ACF compat)" )
	@Test
	public void testURLBindResolvesByName() {
		runtime.executeSource(
		    """
		    bx:ajaxproxy bind="url:do.cfm?val={myInput}" {}
		    result = getBoxContext().getBuffer().toString()
		    """,
		    context
		);

		String output = variables.getAsString( Key.of( "result" ) );
		assertThat( output ).contains( "_bxFindEl" );
		assertThat( output ).contains( "getElementsByName" );
	}

	// -------------------------------------------------------------------------
	// JavaScript bind expression
	// -------------------------------------------------------------------------

	@DisplayName( "It generates event-driven code for javascript: bind with {element} tokens" )
	@Test
	public void testJSBindWithToken() {
		runtime.executeSource(
		    """
		    bx:ajaxproxy bind="javascript:test({input1})" onSuccess="handleResult" {}
		    result = getBoxContext().getBuffer().toString()
		    """,
		    context
		);

		String output = variables.getAsString( Key.of( "result" ) );
		assertThat( output ).contains( "_bxEval" );
		assertThat( output ).contains( "addEventListener" );
		assertThat( output ).contains( "input1" );
		assertThat( output ).contains( "handleResult(result)" );
	}

	@DisplayName( "It generates code for javascript: bind without tokens (no listeners)" )
	@Test
	public void testJSBindWithoutTokens() {
		runtime.executeSource(
		    """
		    bx:ajaxproxy bind="javascript:getDate()" onSuccess="showDate" {}
		    result = getBoxContext().getBuffer().toString()
		    """,
		    context
		);

		String output = variables.getAsString( Key.of( "result" ) );
		assertThat( output ).contains( "_bxEval" );
		assertThat( output ).doesNotContain( "addEventListener" );
		assertThat( output ).contains( "showDate(result)" );
	}
}