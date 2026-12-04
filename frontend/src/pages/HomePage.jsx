import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../components/Layout';
import { useStore } from '../context/StoreContext';
import { assetUrl } from '../services/api';
import { setSeoMeta } from '../utils/seo';

export default function HomePage() {
  const { homeData } = useStore();
  useEffect(() => {
    setSeoMeta({
      title: 'Used bike | Cycle Service | Bike Repair | Edgware Cycles - Edgware Cycles',
      description: 'Edgware Cycles a name of trusted brand providing best bike repair services. Also deals in brand new bikes and second hand bicycles at Edgware Cycles',
      keywords: 'edgware cycle, cycle repairs, new bike, bike mechanic, bicycle handyman, buy new cycle, new bike, 2nd hand bike, second-hand bike, HS bike, Hs ebike,',
      canonicalPath: '/'
    });
  }, []);
  const ourBikes = homeData?.ourBikes || [];
  const accessories = homeData?.accessories || [];
  const specialOffers = homeData?.specialOffers || [];

  return (
    <Layout>
      {/* Welcome Section matching exact live site */}
      <section className="ec-welcome">
        <h1>Welcome To Edgware Cycles</h1>
        <div className="ec-welcome-body">
          <div className="ec-welcome-text">
            <p>
              Edgware Cycles is the name of trust in the field of bike repair and seller of second hand bikes.
              We get second hand bikes through sales from different means of purchasing and give finished shape
              for resale purpose.
            </p>
            <p>
              We have team of adepts who have accumulated 100 plus years of experience in this field. We have
              workshop along with the latest tools and spare parts of cycles using in this era including, center
              points, links, tires, tubes, brakes, lights, gears and much more to explore for a perfect ride. We
              offer you best service packages for your bike. We do it not only for the sake of earnings but we
              also love cycles. We assure our customers for quality services and best spare parts where else we
              also deal in second hand bicycles and brand new bikes. We offers best pricing plan for those who
              want to repair or purchase a bike then Edgware Bicycles would be the best place for them.
            </p>
            <p>
              Our bike repairing experts are also best adviser for the new riders or those who want expert advice
              to modify their bike.
            </p>
          </div>
          <img
            className="ec-welcome-image"
            src="/styleImages/welcome.png"
            alt="Edgware Cycles Shop"
            onError={(e) => { e.currentTarget.style.display = 'none'; }}
          />
        </div>
      </section>

      {/* Our Bikes - Title at TOP, Image below (exact match) */}
      <div className="ec-section-heading">
        <span>Our Bikes</span>
        <Link to="/search">&gt; View All Products</Link>
      </div>
      <div className="ec-grid-3">
        {ourBikes.map((cat) => (
          <Link key={cat._id} to={`/category/${cat.legacyCatId || cat.slug}`} className="ec-cat-card">
            <span style={{ marginTop: 0, marginBottom: 8 }}>{cat.name}</span>
            <img
              src={assetUrl(cat.image)}
              alt={cat.name}
              onError={(e) => { e.currentTarget.src = '/styleImages/catnophoto.gif'; }}
            />
          </Link>
        ))}
      </div>

      {/* Accessories - Title at TOP, Image below (exact match) */}
      <div className="ec-section-heading">
        <span>Accessories</span>
        <Link to="/search">&gt; View All Products</Link>
      </div>
      <div className="ec-grid-4">
        {accessories.map((cat) => (
          <Link key={cat._id} to={`/category/${cat.legacyCatId || cat.slug}`} className="ec-cat-card">
            <span style={{ marginTop: 0, marginBottom: 8 }}>{cat.name}</span>
            <img
              src={assetUrl(cat.image)}
              alt={cat.name}
              onError={(e) => { e.currentTarget.src = '/styleImages/catnophoto.gif'; }}
            />
          </Link>
        ))}
      </div>

      {/* Special Offers */}
      <div className="ec-section-heading">
        <span>Special Offers</span>
        <Link to="/search?special=true">&gt; View All Products</Link>
      </div>
      <div className="ec-grid-4">
        {specialOffers.map((prod) => {
          const hasSale = prod.salePrice > 0 && prod.salePrice < prod.price;
          const displayPrice = hasSale ? prod.salePrice : prod.price;
          return (
            <div key={prod._id} className="ec-prod-card">
              <Link to={`/product/${prod.legacyProductId || prod._id}`}>
                <div className="ec-prod-title">{prod.name}</div>
                <img
                  src={assetUrl(prod.image)}
                  alt={prod.name}
                  onError={(e) => { e.currentTarget.src = '/styleImages/catnophoto.gif'; }}
                />
              </Link>
              <div className="ec-prod-price">
                {displayPrice > 0 ? `£${Number(displayPrice).toFixed(2)}` : ''}
              </div>
              <Link to={`/product/${prod.legacyProductId || prod._id}`} className="ec-btn-details">
                Details
              </Link>
            </div>
          );
        })}
      </div>
    </Layout>
  );
}
