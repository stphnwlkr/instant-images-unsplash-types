<?php
/**
 * Plugin Name: Search Types for Instant Images
 * Description: Adds Unsplash illustration, creator, and collection search to Instant Images.
 * Version: 0.1.5
 * Update URI: https://github.com/stphnwlkr/instant-images-unsplash-types
 * Requires PHP: 8.0
 * Requires Plugins: instant-images
 */

namespace InstantImagesSearchTypes;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

function can_use() {
	return class_exists( '\InstantImages' ) && \InstantImages::instant_img_has_access();
}

require_once __DIR__ . '/github-updates.php';

const KEY_OPTION = 'iist_unsplash_credentials';
const SETTINGS_PAGE = 'instant-images-search-types';

function access_key() {
	$options = get_option( KEY_OPTION, [] );
	return (string) ( $options['access_key'] ?? '' );
}

function sanitize_credentials( $input ) {
	if ( ! is_array( $input ) || ! empty( $input['remove_key'] ) ) {
		return [];
	}
	$key = sanitize_text_field( $input['access_key'] ?? '' );
	if ( '' === $key ) {
		$key = access_key();
	}
	return '' === $key ? [] : [ 'access_key' => $key ];
}

function settings_page() {
	if ( ! current_user_can( 'manage_options' ) ) {
		return;
	}

	$key     = access_key();
	$has_key = '' !== $key;
	?>
	<div class="wrap iist-settings">
		<h1>Search Types for Instant Images</h1>
		<form action="options.php" method="post" class="iist-settings-card" aria-labelledby="iist-settings-heading">
			<?php settings_fields( SETTINGS_PAGE ); ?>
			<div class="iist-settings-card-header">
				<div>
					<h2 id="iist-settings-heading">Unsplash connection</h2>
					<p>Enable Illustrations, Users, and Collections in Instant Images.</p>
				</div>
				<span class="iist-key-status<?php echo $has_key ? ' iist-key-status-saved' : ''; ?>">
					<?php echo $has_key ? 'Key saved' : 'No key saved'; ?>
				</span>
			</div>
			<div class="iist-settings-card-body">
				<label for="iist-unsplash-access-key">Unsplash access key</label>
				<div class="iist-key-field">
					<input type="password" id="iist-unsplash-access-key" name="<?php echo esc_attr( KEY_OPTION ); ?>[access_key]" value="<?php echo esc_attr( $key ); ?>" autocomplete="new-password" spellcheck="false" aria-describedby="iist-unsplash-key-help">
					<button type="button" class="button" id="iist-show-key" aria-controls="iist-unsplash-access-key" hidden>Show key</button>
				</div>
				<p id="iist-unsplash-key-help">
					<?php if ( $has_key ) : ?>
						Edit the field to replace the saved key. Use Remove saved key to clear it.
					<?php else : ?>
						Copy the access key from your Unsplash application.
					<?php endif; ?>
				</p>
				<div class="iist-settings-resources" aria-label="Unsplash developer resources" role="group">
					<a href="https://unsplash.com/oauth/applications" target="_blank" rel="noopener noreferrer">Your Unsplash applications <span aria-hidden="true">↗</span></a>
					<a href="https://unsplash.com/documentation" target="_blank" rel="noopener noreferrer">API documentation <span aria-hidden="true">↗</span></a>
				</div>
			</div>
			<div class="iist-settings-card-footer">
				<?php if ( $has_key ) : ?>
					<label class="iist-remove-key"><input type="checkbox" name="<?php echo esc_attr( KEY_OPTION ); ?>[remove_key]" value="1"> Remove saved key</label>
				<?php endif; ?>
				<?php submit_button( 'Save settings', 'primary', 'submit', false ); ?>
			</div>
		</form>
	</div>
	<?php
}

add_action(
	'admin_init',
	static function () {
		register_setting(
			SETTINGS_PAGE,
			KEY_OPTION,
			[
				'type'              => 'array',
				'default'           => [],
				'sanitize_callback' => __NAMESPACE__ . '\sanitize_credentials',
			]
		);
	}
);

add_action(
	'admin_menu',
	static function () {
		add_options_page(
			'Search Types for Instant Images',
			'Instant Images Search Types',
			'manage_options',
			SETTINGS_PAGE,
			__NAMESPACE__ . '\settings_page'
		);
	}
);

add_filter(
	'plugin_action_links_' . plugin_basename( __FILE__ ),
	static function ( $links ) {
		if ( current_user_can( 'manage_options' ) ) {
			$url = admin_url( 'options-general.php?page=' . SETTINGS_PAGE );
			array_unshift( $links, '<a href="' . esc_url( $url ) . '">Settings</a>' );
		}
		return $links;
	}
);

function unsplash_request( $path, $params ) {
	$key = access_key();
	if ( '' === $key ) {
		return new \WP_Error( 'missing_key', 'Add an Unsplash access key under Settings → Instant Images Search Types to use this search type.', [ 'status' => 400 ] );
	}

	$response = wp_safe_remote_get(
		add_query_arg( $params, 'https://api.unsplash.com' . $path ),
		[
			'headers'     => [ 'Authorization' => 'Client-ID ' . $key, 'Accept-Version' => 'v1' ],
			'redirection' => 0,
			'timeout'     => 12,
		]
	);

	if ( ! is_wp_error( $response ) && 200 === wp_remote_retrieve_response_code( $response ) ) {
		$data = json_decode( wp_remote_retrieve_body( $response ), true );
		if ( is_array( $data ) ) {
			return $data;
		}
	}

	$status = is_wp_error( $response ) ? 0 : wp_remote_retrieve_response_code( $response );
	$remaining = is_wp_error( $response ) ? '' : wp_remote_retrieve_header( $response, 'x-ratelimit-remaining' );
	if ( 429 === $status || ( 403 === $status && '0' === (string) $remaining ) ) {
		return new \WP_Error(
			'unsplash_rate_limit',
			'Your Unsplash app has reached its hourly request limit. Try again after the limit resets.',
			[ 'status' => 429 ]
		);
	}
	$message = match ( $status ) {
		401 => 'Unsplash rejected the access key saved in Instant Images Search Types settings.',
		403 => 'Unsplash denied this request.',
		default => 'Unsplash could not complete the request. Try again.',
	};
	return new \WP_Error( 'unsplash_request_failed', $message, [ 'status' => 502 ] );
}

function search( \WP_REST_Request $request ) {
	$mode = $request['mode'];
	$query = sanitize_text_field( (string) $request['q'] );
	$group = (string) $request['group'];
	$page = max( 1, absint( $request['page'] ) );
	$params = [ 'page' => $page, 'per_page' => 20 ];

	if ( '' !== $group && in_array( $mode, [ 'users', 'collections' ], true ) ) {
		$path = '/' . $mode . '/' . rawurlencode( $group ) . '/photos';
	} else {
		if ( '' === $query ) {
			return new \WP_Error( 'missing_query', 'Enter a search term.', [ 'status' => 400 ] );
		}
		$path = '/search/' . $mode;
		$params['query'] = $query;
	}

	if ( 'illustrations' === $mode ) {
		foreach ( [ 'orientation', 'color' ] as $filter ) {
			if ( '' !== $request[ $filter ] ) {
				$params[ $filter ] = $request[ $filter ];
			}
		}
	}

	if ( 'illustrations' === $mode || '' !== $group ) {
		$params['content_filter'] = 'high' === apply_filters( 'instant_images_unsplash_content_filter', 'low' ) ? 'high' : 'low';
	}

	$data = unsplash_request( $path, $params );
	if ( is_wp_error( $data ) ) {
		return $data;
	}

	$rows = $data['results'] ?? $data;
	return [
		'results' => $rows,
		'total'   => isset( $data['total'] ) ? (int) $data['total'] : null,
		'more'    => isset( $data['total_pages'] ) ? $page < $data['total_pages'] : count( $rows ) === $params['per_page'],
	];
}

function track( \WP_REST_Request $request ) {
	$result = unsplash_request( '/photos/' . rawurlencode( $request['id'] ) . '/download', [ 'ixid' => $request['ixid'] ] );
	return is_wp_error( $result ) ? $result : [ 'tracked' => true ];
}

add_action(
	'rest_api_init',
	static function () {
		register_rest_route(
			'instant-images-search-types/v1',
			'/search',
			[
				'methods'             => 'GET',
				'permission_callback' => __NAMESPACE__ . '\\can_use',
				'callback'            => __NAMESPACE__ . '\\search',
				'args'                => [
					'mode'  => [ 'required' => true, 'type' => 'string', 'enum' => [ 'illustrations', 'users', 'collections' ] ],
					'q'     => [ 'type' => 'string', 'default' => '', 'maxLength' => 250 ],
					'group' => [ 'type' => 'string', 'default' => '', 'pattern' => '^[A-Za-z0-9_-]{0,80}$' ],
					'page'  => [ 'type' => 'integer', 'default' => 1, 'minimum' => 1 ],
					'orientation' => [ 'type' => 'string', 'default' => '', 'enum' => [ '', 'landscape', 'portrait', 'squarish' ] ],
					'color' => [ 'type' => 'string', 'default' => '', 'enum' => [ '', 'black_and_white', 'black', 'white', 'yellow', 'green', 'orange', 'red', 'purple', 'magenta', 'teal', 'blue' ] ],
				],
			]
		);
		register_rest_route(
			'instant-images-search-types/v1',
			'/track',
			[
				'methods'             => 'POST',
				'permission_callback' => __NAMESPACE__ . '\\can_use',
				'callback'            => __NAMESPACE__ . '\\track',
				'args'                => [
					'id'   => [ 'required' => true, 'type' => 'string', 'pattern' => '^[A-Za-z0-9_-]{11}$' ],
					'ixid' => [ 'type' => 'string', 'default' => '', 'pattern' => '^[A-Za-z0-9_=-]{0,512}$' ],
				],
			]
		);
	}
);

add_action(
	'admin_enqueue_scripts',
	static function ( $hook ) {
		if ( 'settings_page_' . SETTINGS_PAGE === $hook ) {
			wp_enqueue_script( 'instant-images-search-types-settings', plugins_url( 'settings.js', __FILE__ ), [], '0.1.5', true );
			wp_enqueue_style( 'instant-images-search-types-settings', plugins_url( 'settings.css', __FILE__ ), [], '0.1.5' );
			return;
		}
		if ( ! can_use() ) {
			return;
		}
		wp_enqueue_script( 'instant-images-search-types', plugins_url( 'search-types.js', __FILE__ ), [], '0.1.5', true );
		wp_enqueue_style( 'instant-images-search-types', plugins_url( 'search-types.css', __FILE__ ), [], '0.1.5' );
		wp_add_inline_script(
			'instant-images-search-types',
			'window.instantImagesSearchTypes = ' . wp_json_encode(
				[
					'search'   => rest_url( 'instant-images-search-types/v1/search' ),
					'track'    => rest_url( 'instant-images-search-types/v1/track' ),
					'download' => rest_url( 'instant-images/download/' ),
					'media'    => rest_url( 'wp/v2/media/' ),
					'nonce'    => wp_create_nonce( 'wp_rest' ),
				],
				JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT
			) . ';',
			'before'
		);
	}
);
