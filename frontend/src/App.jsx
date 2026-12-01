import React from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { StoreProvider } from './context/StoreContext';
import HomePage from './pages/HomePage';
import CategoryPage from './pages/CategoryPage';
import ProductPage from './pages/ProductPage';
import SearchPage from './pages/SearchPage';
import { CartPage, CheckoutPage } from './pages/CartCheckoutPage';
import { AccountPage, LoginPage, RegisterPage } from './pages/AuthAccountPages';
import { ContactPage, DocumentPageView } from './pages/CmsContactPages';
import AdminPage from './pages/AdminPage';

/**
 * Resolves legacy CubeCart PHP SEO URLs without breaking indexed links:
 * - .../prod_1520.html
 * - .../cat_210.html
 * - .../info_9.html
 * - .../_saleItems.html
 * - /index.php?_a=viewProd&productId=1520 | viewCat&catId=210 | viewDoc&docId=9
 */
function LegacyRouteResolver() {
  const { pathname, search } = useLocation();
  const params = new URLSearchParams(search);

  const action = params.get('_a');
  if (pathname.endsWith('/index.php') && action) {
    if (action === 'viewProd' && params.get('productId')) {
      return <ProductPage legacyId={params.get('productId')} />;
    }
    if (action === 'viewCat' && params.get('catId')) {
      const catId = params.get('catId');
      if (catId === 'saleItems') return <SearchPage specialOnly />;
      return <CategoryPage legacyId={catId} />;
    }
    if (action === 'viewDoc' && params.get('docId')) {
      return <DocumentPageView legacyDocId={params.get('docId')} />;
    }
  }

  const prodMatch = pathname.match(/\/prod_(\d+)(?:\.[a-z]+)?$/i);
  if (prodMatch) return <ProductPage legacyId={prodMatch[1]} />;

  const catMatch = pathname.match(/\/cat_(\d+)(?:\.[a-z]+)?$/i);
  if (catMatch) return <CategoryPage legacyId={catMatch[1]} />;

  const infoMatch = pathname.match(/\/info_(\d+)(?:\.[a-z]+)?$/i);
  if (infoMatch) return <DocumentPageView legacyDocId={infoMatch[1]} />;

  if (/_saleItems(?:\.[a-z]+)?$/i.test(pathname)) {
    return <SearchPage specialOnly />;
  }

  return <HomePage />;
}

export default function App() {
  return (
    <StoreProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/category/:id" element={<CategoryPage />} />
          <Route path="/product/:id" element={<ProductPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/cart" element={<CartPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/account" element={<AccountPage />} />
          <Route path="/page/:slug" element={<DocumentPageView />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="*" element={<LegacyRouteResolver />} />
        </Routes>
      </BrowserRouter>
    </StoreProvider>
  );
}
