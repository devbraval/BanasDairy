import React, { useEffect, useRef } from 'react';
import * as echarts from 'echarts';

export default function EChartBox({
  id,
  option,
  emptyMessage,
  className = 'ch',
  style,
}) {
  const containerRef = useRef(null);
  const chartRef = useRef(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || emptyMessage || !option) {
      if (chartRef.current) {
        chartRef.current.dispose();
        chartRef.current = null;
      }
      return undefined;
    }

    if (!chartRef.current) {
      chartRef.current = echarts.init(el);
    }
    chartRef.current.setOption(option, true);
    chartRef.current.resize();

    const handleResize = () => {
      if (chartRef.current) chartRef.current.resize();
    };
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, [option, emptyMessage]);

  useEffect(() => {
    return () => {
      if (chartRef.current) {
        chartRef.current.dispose();
        chartRef.current = null;
      }
    };
  }, []);

  if (emptyMessage) {
    return (
      <div className={className} id={id} style={style}>
        <div
          className="unavail"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            height: '100%',
            padding: '16px',
            textAlign: 'center',
          }}
        >
          {emptyMessage}
        </div>
      </div>
    );
  }

  return <div ref={containerRef} className={className} id={id} style={style} />;
}
