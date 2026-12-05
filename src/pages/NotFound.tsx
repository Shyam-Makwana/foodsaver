import { Link } from 'react-router';
import { Empty } from '../components/ui';

export default function NotFound() {
  return (
    <div className="wrap page">
      <h1 className="sr-only">Page not found</h1>
      <Empty icon="bowl" text="This plate is empty. The page you wanted is not here.">
        <div className="row"><Link to="/browse" className="btn btn-primary">Find food</Link><Link to="/" className="btn btn-ghost">Home</Link></div>
      </Empty>
    </div>
  );
}
