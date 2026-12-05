
import { Clock, Download } from "lucide-react";

function FileSettings({
    expiration,
    setExpiration,
    downloadLimit,
    setDownloadLimit
}) {
    return (
        <div className="file-settings">
            <div className="setting-group">
                <label htmlFor="expiration">
                    <Clock size={18} />
                    Expiration Time
                </label>

                <select
                    id="expiration"
                    value={expiration}
                    onChange={(event) =>
                        setExpiration(event.target.value)
                    }
                >
                    <option value="1">1 hour</option>
                    <option value="24">24 hours</option>
                    <option value="168">7 days</option>
                    <option value="never">Never</option>
                </select>
            </div>

            <div className="setting-group">
                <label htmlFor="downloadLimit">
                    <Download size={18} />
                    Download Limit
                </label>

                <select
                    id="downloadLimit"
                    value={downloadLimit}
                    onChange={(event) =>
                        setDownloadLimit(event.target.value)
                    }
                >
                    <option value="1">1 download</option>
                    <option value="5">5 downloads</option>
                    <option value="10">10 downloads</option>
                    <option value="50">50 downloads</option>
                    <option value="unlimited">
                        Unlimited
                    </option>
                </select>
            </div>
        </div>
    );
}

export default FileSettings;
