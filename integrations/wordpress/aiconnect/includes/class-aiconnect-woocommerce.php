<?php
/**
 * The price and stock of a WooCommerce product, as its page shows them, for the product's entry in the MCP tools.
 * WooCommerce keeps both in product meta and its templates print them outside the content, so without them the
 * tools find a product and cannot tell a shopper what it costs or whether it is in stock. A field carries only what
 * the product's page shows to the same requester, read through the filters WooCommerce's own templates run, so a
 * plugin that hides prices from visitors who are not signed in, or a shop that hides its stock quantity, hides them
 * from the tools too. The tools' requests carry no REST nonce, so WordPress runs them with no user signed in, even
 * when the visitor's browser sends the cookie of a signed in user. A site without WooCommerce gets nothing from this
 * class, even for a post type of its own named product.
 *
 * @package AIConnect
 */

defined( 'ABSPATH' ) || exit;

final class AIConnect_WooCommerce {

	// WooCommerce's stock statuses in the words its product page uses. A status another plugin adds keeps its name.
	const STOCK_STATUSES = array(
		'instock'     => 'in stock',
		'outofstock'  => 'out of stock',
		'onbackorder' => 'on backorder',
	);

	/**
	 * The product's price in the shop's currency and format, its regular and sale price when its page shows the
	 * sale, its stock status, and its stock quantity when its page shows it. Nothing for a post that is not a
	 * WooCommerce product.
	 *
	 * @param WP_Post $post The loop's current post.
	 */
	public static function product_fields( WP_Post $post ): array {
		$product = 'product' === $post->post_type && function_exists( 'wc_get_product' ) ? wc_get_product( $post ) : null;
		if ( ! $product ) {
			return array();
		}
		return self::price( $product ) + self::stock( $product );
	}

	/**
	 * The price fields, each given only when the price the product's page shows holds its amount. get_price_html()
	 * runs the filters a plugin uses to hide a price or to ask the visitor to log in, so a page that shows no amount
	 * gives no price, and a page that does not strike the regular price through gives no sale.
	 *
	 * @param WC_Product $product The product.
	 */
	private static function price( WC_Product $product ): array {
		list( $prices, $regular ) = self::shown_prices( $product );
		if ( ! $prices ) {
			return array();
		}
		$page = self::text( $product->get_price_html() );
		$low  = self::money( min( $prices ) );
		$high = self::money( max( $prices ) );
		if ( ! self::shows( $page, $low ) || ! self::shows( $page, $high ) ) {
			return array();
		}
		$shown  = $low === $high ? $low : sprintf( '%s to %s', $low, $high );
		$fields = array( 'price' => $shown );
		$was    = $regular ? self::money( max( $regular ) ) : '';
		// The page strikes the regular price through only when it shows one price and one regular price.
		$sale = $low === $high && $regular && min( $regular ) === max( $regular ) && $product->is_on_sale();
		if ( $sale && self::shows( $page, $was ) ) {
			$fields['regular_price'] = $was;
			$fields['sale_price']    = $shown;
		}
		return $fields + array( 'currency' => get_woocommerce_currency() );
	}

	/**
	 * The prices the product's page shows, with or without taxes as the shop displays them: those of the
	 * variations of a variable product, of the children of a grouped product, or the product's own. The filters
	 * of pricing plugins apply, so the prices are those the page shows the same requester.
	 *
	 * @param WC_Product $product The product.
	 * @return array The current prices, then the regular prices, each a list of numbers.
	 */
	private static function shown_prices( WC_Product $product ): array {
		if ( $product instanceof WC_Product_Variable ) {
			$prices = $product->get_variation_prices( true );
			return array( array_map( 'floatval', $prices['price'] ), array_map( 'floatval', $prices['regular_price'] ) );
		}
		if ( $product instanceof WC_Product_Grouped ) {
			// A grouped product's page shows the range of its visible children's prices, and never a sale.
			$children = array_map( 'wc_get_product', $product->get_children() );
			$prices   = array();
			foreach ( array_filter( $children, 'wc_products_array_filter_visible_grouped' ) as $child ) {
				if ( '' !== $child->get_price() ) {
					$prices[] = (float) wc_get_price_to_display( $child );
				}
			}
			return array( $prices, array() );
		}
		if ( '' === $product->get_price() ) {
			return array( array(), array() );
		}
		return array(
			array( (float) wc_get_price_to_display( $product ) ),
			array( (float) wc_get_price_to_display( $product, array( 'price' => $product->get_regular_price() ) ) ),
		);
	}

	/**
	 * The stock the product's page shows. Its status, when the page has a stock line, or when the product is in stock
	 * and WooCommerce has nothing to say of it, as for a product whose stock the shop does not track, whose page
	 * offers it for sale. Its quantity, when the stock line shows it: WooCommerce writes the quantity in that line as
	 * the shop's stock display setting says, always, only at or below the low stock threshold, or never.
	 *
	 * @param WC_Product $product The product.
	 */
	private static function stock( WC_Product $product ): array {
		$status = $product->get_stock_status();
		$line   = self::text( wc_get_stock_html( $product ) );
		$silent = '' === ( $product->get_availability()['availability'] ?? '' );
		if ( '' === $line && ! ( $silent && 'instock' === $status ) ) {
			return array();
		}
		$fields   = array( 'stock_status' => self::STOCK_STATUSES[ $status ] ?? $status );
		$quantity = $product->managing_stock() ? $product->get_stock_quantity() : null;
		if ( null === $quantity || ! self::shows( $line, (string) wc_format_stock_quantity_for_display( $quantity, $product ) ) ) {
			return $fields;
		}
		return $fields + array( 'stock_quantity' => $quantity );
	}

	/**
	 * Whether a text shows an amount or a quantity as a number of its own, so that 5,00 € is not read in 15,00 €.
	 *
	 * @param string $text The text the page shows.
	 * @param string $part The amount or quantity as the shop writes it.
	 */
	private static function shows( string $text, string $part ): bool {
		return '' !== $part && 1 === preg_match( '/(?<![\d.,])' . preg_quote( $part, '/' ) . '(?!\d)/u', $text );
	}

	/**
	 * An amount as the shop writes it, such as $89.00 or 89,00 €, as plain text.
	 *
	 * @param float $amount The amount.
	 */
	private static function money( float $amount ): string {
		return self::text( wc_price( $amount ) );
	}

	/**
	 * WooCommerce's markup as plain text: wc_price() writes the currency symbol as an HTML entity, and a
	 * non-breaking space between the amount and a symbol after it.
	 *
	 * @param string $html The markup.
	 */
	private static function text( string $html ): string {
		$text = html_entity_decode( wp_strip_all_tags( $html ), ENT_QUOTES | ENT_HTML5, 'UTF-8' );
		return trim( preg_replace( '/\s+/u', ' ', $text ) ?? $text );
	}
}
