<?php
/**
 * WordPress update metadata for the public GitHub release ZIP.
 */

namespace InstantImagesSearchTypes;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

function github_update( $update, $plugin_data, $plugin_file ) {
	$slug = 'instant-images-unsplash-types';
	$repo = 'stphnwlkr/' . $slug;
	$uri  = 'https://github.com/' . $repo;

	if ( plugin_basename( __DIR__ . '/' . $slug . '.php' ) !== $plugin_file || $uri !== ( $plugin_data['UpdateURI'] ?? '' ) ) {
		return $update;
	}

	$response = wp_safe_remote_get(
		'https://api.github.com/repos/' . $repo . '/releases/latest',
		[
			'headers' => [ 'Accept' => 'application/vnd.github+json' ],
			'timeout' => 5,
			'redirection' => 0,
		]
	);

	if ( is_wp_error( $response ) || 200 !== wp_remote_retrieve_response_code( $response ) ) {
		return $update;
	}

	$release = json_decode( wp_remote_retrieve_body( $response ), true );
	$tag     = $release['tag_name'] ?? '';
	if ( ! is_string( $tag ) || ! preg_match( '/^v([0-9]+\.[0-9]+\.[0-9]+)$/D', $tag, $matches ) || ! empty( $release['draft'] ) || ! empty( $release['prerelease'] ) ) {
		return $update;
	}

	$version = $matches[1];
	$name    = $slug . '-' . $version . '.zip';
	$package = $uri . '/releases/download/' . $tag . '/' . $name;

	foreach ( (array) ( $release['assets'] ?? [] ) as $asset ) {
		if ( $name === ( $asset['name'] ?? '' ) && $package === ( $asset['browser_download_url'] ?? '' ) && 'uploaded' === ( $asset['state'] ?? '' ) ) {
			return [
				'id'           => $uri,
				'slug'         => $slug,
				'version'      => $version,
				'url'          => $uri . '/releases/tag/' . $tag,
				'package'      => $package,
				'requires_php' => '8.0',
			];
		}
	}

	return $update;
}

add_filter( 'update_plugins_github.com', __NAMESPACE__ . '\\github_update', 10, 3 );
